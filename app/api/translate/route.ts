import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getAdminSupabase } from '@/lib/supabase';

export const maxDuration = 60;

const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash',
];

function splitIntoChunks(text: string, maxChars = 2500): string[] {
  const paragraphs = text.split(/\n+/);
  const chunks: string[] = [];
  let current = '';

  for (const p of paragraphs) {
    if ((current + '\n' + p).length > maxChars && current.length > 0) {
      chunks.push(current.trim());
      current = p;
    } else {
      current += (current ? '\n\n' : '') + p;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: string,
  systemInstruction?: string
): Promise<string> {
  let lastError: any = null;

  for (const modelName of FALLBACK_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        if (response.text) return response.text;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || '';
        // 503 (High demand) သို့မဟုတ် 429 (Rate limit) ဖြစ်ပါက ခဏစောင့်ပြီး နောက် Model သို့ ပြောင်းစမ်းမည်
        if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429') || msg.includes('404')) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastError || new Error('AI ဘာသာပြန်စနစ် ခေတ္တအလုပ်များနေပါသည်။ ခဏနေမှ ပြန်စမ်းကြည့်ပါ။');
}

export async function POST(req: Request) {
  try {
    const { novelId, chapterNumber, sourceText, mode, userApiKey } = await req.json();

    const apiKey = userApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Gemini API Key ထည့်သွင်းပေးပါ' }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });
    const supabase = getAdminSupabase();

    let novel: any = null;
    let locks: any[] = [];
    let tmList: any[] = [];

    if (novelId) {
      const [novelRes, locksRes, tmRes] = await Promise.all([
        supabase.from('novels').select('*').eq('id', novelId).single(),
        supabase.from('term_locks').select('*').eq('novel_id', novelId),
        supabase.from('translation_memory').select('*').eq('novel_id', novelId).limit(50),
      ]);
      novel = novelRes.data;
      locks = locksRes.data || [];
      tmList = tmRes.data || [];
    }

    const lockedTermsText = locks
      .map((l) => `- "${l.source_term}" -> "${l.locked_translation}"`)
      .join('\n');

    const tmText = tmList
      .map((t) => `- "${t.source_sentence}" => "${t.translated_sentence}"`)
      .join('\n');

    const contextData = novel?.context_memory || { summary: '', relationships: '', tone_notes: '' };

    const systemPrompt = `သင်သည် ကျွမ်းကျင်သော မြန်မာစာပေ ဘာသာပြန်နှင့် စာတည်းဖြစ်သည်။
စည်းကမ်းချက်များ-
၁။ အောက်ပါ Locked Terms (ဇာတ်ကောင်အမည်နှင့် အထူးစကားလုံးများ) ကို လုံးဝမပြောင်းလဲဘဲ တစ်သမတ်တည်း သုံးပါ-
${lockedTermsText || 'မရှိသေးပါ'}

၂။ Chapter Context Memory (ယခင်အခန်းများမှ ဇာတ်ကြောင်းနှင့် ဆက်ဆံရေး မှတ်စု)-
အကျဉ်းချုပ်: ${contextData.summary || 'မရှိသေးပါ'}
ဆက်ဆံရေးနှင့် နာမ်စား: ${contextData.relationships || 'မရှိသေးပါ'}

၃။ Translation Memory (အရင်ဘာသာပြန်ထားသော စာကြောင်းပုံစံများ)-
${tmText || 'မရှိသေးပါ'}

၄။ မြန်မာစာလုံးပေါင်း မှန်ကန်ပြီး သဘာဝကျသော ဝတ္ထုအရေးအသား ဖြစ်ရမည်။ တရုတ်/အင်္ဂလိပ် စာလုံးများ လုံးဝမကျန်စေရ။`;

    const chunks = splitIntoChunks(sourceText, 2500);
    const translatedChunks: string[] = [];

    for (const chunk of chunks) {
      const prompt =
        mode === 'proofread'
          ? `အောက်ပါ မြန်မာဘာသာပြန်စာသားကို စာလုံးပေါင်းမှားများ ပြင်ဆင်ပြီး ကျန်နေသော တခြားဘာသာစကားများကို မြန်မာလို အချောသတ် ပြန်ပြင်ပေးပါ (စာသားသက်သက်သာ ပြန်ပေးပါ)-\n\n${chunk}`
          : `အောက်ပါ ဝတ္ထုစာပိုဒ်ကို မြန်မာဘာသာသို့ သဘာဝကျကျ ဘာသာပြန်ပေးပါ (ဘာသာပြန်စာသားသက်သက်သာ ပြန်ပေးပါ)-\n\n${chunk}`;

      const resultText = await generateWithFallback(ai, prompt, systemPrompt);
      translatedChunks.push(resultText);
    }

    const finalTranslation = translatedChunks.join('\n\n');

    if (mode === 'translate' && novelId && chapterNumber) {
      try {
        const summaryText = await generateWithFallback(
          ai,
          `အောက်ပါ အခန်း (${chapterNumber}) ၏ အဓိကအဖြစ်အပျက်နှင့် ဇာတ်ကောင်အခေါ်အဝေါ် ပြောင်းလဲမှုကို စာကြောင်း ၃ ကြောင်းဖြင့် အကျဉ်းချုပ်ပေးပါ-\n\n${finalTranslation.slice(0, 4000)}`
        );

        const updatedContext = {
          summary: `${contextData.summary ? contextData.summary + ' | ' : ''}Ch.${chapterNumber}: ${summaryText}`,
          relationships: contextData.relationships,
          tone_notes: contextData.tone_notes,
        };

        await supabase.from('novels').update({ context_memory: updatedContext }).eq('id', novelId);
      } catch {
        // Summary အကျဉ်းချုပ် မအောင်မြင်လည်း မူရင်းဘာသာပြန်စာသားကို ဆက်ပို့ပေးမည်
      }
    }

    return NextResponse.json({
      success: true,
      result: finalTranslation,
      chunksProcessed: chunks.length,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
