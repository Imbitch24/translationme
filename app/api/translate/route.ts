import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/supabase';

export const maxDuration = 60;

// Groq Account ထဲတွင် လက်ရှိ အသုံးပြုခွင့်ရနေသော Model ကို အလိုအလျောက် ရှာဖွေခေါ်ဆိုပေးမည့် Function
async function generateWithGroq(groqKey: string, prompt: string, systemInstruction: string) {
  let modelsToTry = [
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'qwen/qwen3-32b',
    'meta-llama/llama-4-scout-17b-16e-instruct',
  ];

  // သင့် API Key ဖြင့် လက်ရှိရနိုင်သော Model စာရင်းကို Groq Server မှ တိုက်ရိုက်စစ်ဆေးမည်
  try {
    const listRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${groqKey}` },
    });
    if (listRes.ok) {
      const listData = await listRes.json();
      const availableIds: string[] = (listData?.data || [])
        .map((m: any) => m.id)
        .filter(
          (id: string) =>
            !id.includes('whisper') &&
            !id.includes('guard') &&
            !id.includes('tts') &&
            !id.includes('orpheus')
        );

      if (availableIds.length > 0) {
        // ဦးစားပေး Model များကို အရင်စီပြီး ကျန်သည့် အလုပ်လုပ်သော Model များကိုပါ ထည့်ပေါင်းမည်
        const preferred = modelsToTry.filter((m) => availableIds.includes(m));
        const others = availableIds.filter((m) => !preferred.includes(m));
        modelsToTry = [...preferred, ...others];
      }
    }
  } catch {
    // Model list ဆွဲမရပါက Default စာရင်းအတိုင်း ဆက်စမ်းမည်
  }

  let lastErr: any = null;

  for (const model of modelsToTry) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || `Groq Error (${res.status})`);
      }

      const text = data?.choices?.[0]?.message?.content;
      if (text) return text;
    } catch (err) {
      lastErr = err;
      continue;
    }
  }

  throw lastErr || new Error('Groq API ခေါ်ဆို၍ မရပါ။ API Key မှန်မမှန် ပြန်စစ်ပေးပါ။');
}

export async function POST(req: Request) {
  try {
    const {
      novelId,
      chapterNumber,
      chunkText,
      sourceText,
      mode,
      userApiKey,
      isLastChunk,
      fullTranslatedText,
    } = await req.json();

    const textToTranslate = chunkText || sourceText;
    if (!textToTranslate) {
      return NextResponse.json({ error: 'ဘာသာပြန်ရန် စာသား မပါဝင်ပါ' }, { status: 400 });
    }

    const groqKey = userApiKey || process.env.GROQ_API_KEY;
    if (!groqKey) {
      return NextResponse.json(
        { error: 'GROQ_API_KEY ထည့်သွင်းပေးပါ (gsk_ ဖြင့် စရပါမည်)' },
        { status: 400 }
      );
    }

    const supabase = getAdminSupabase();

    const [{ data: novel }, { data: locks }, { data: tmList }] = await Promise.all([
      supabase.from('novels').select('*').eq('id', novelId).single(),
      supabase.from('term_locks').select('*').eq('novel_id', novelId),
      supabase.from('translation_memory').select('*').eq('novel_id', novelId).limit(40),
    ]);

    const lockedTermsText = (locks || [])
      .map((l) => `- "${l.source_term}" -> "${l.locked_translation}"`)
      .join('\n');

    const tmText = (tmList || [])
      .map((t) => `- "${t.source_sentence}" => "${t.translated_sentence}"`)
      .join('\n');

    const contextData = novel?.context_memory || { summary: '', relationships: '', tone_notes: '' };

    const systemPrompt = `သင်သည် ကျွမ်းကျင်သော မြန်မာစာပေ ဘာသာပြန်နှင့် စာတည်းဖြစ်သည်။
စည်းကမ်းချက်များ-
၁။ Locked Terms (မပြောင်းလဲရ):
${lockedTermsText || 'မရှိသေးပါ'}

၂။ Chapter Context Memory:
${contextData.summary || 'မရှိသေးပါ'}

၃။ Translation Memory:
${tmText || 'မရှိသေးပါ'}

၄။ မြန်မာစာလုံးပေါင်း မှန်ကန်ပြီး သဘာဝကျသော ဝတ္ထုအရေးအသား ဖြစ်ရမည်။ တရုတ်/အင်္ဂလိပ် စာလုံးများ လုံးဝမကျန်စေရ။`;

    const prompt =
      mode === 'proofread'
        ? `အောက်ပါ မြန်မာဘာသာပြန်စာသားကို စာလုံးပေါင်းမှားများ ပြင်ဆင်ပြီး ကျန်နေသော တခြားဘာသာစကားများကို မြန်မာလို အချောသတ် ပြန်ပြင်ပေးပါ (စာသားသက်သက်သာ ပြန်ပေးပါ)-\n\n${textToTranslate}`
        : `အောက်ပါ ဝတ္ထုစာပိုဒ်ကို မြန်မာဘာသာသို့ သဘာဝကျကျ ဘာသာပြန်ပေးပါ (ဘာသာပြန်စာသက်သက်သာ ပြန်ပေးပါ)-\n\n${textToTranslate}`;

    const resultText = await generateWithGroq(groqKey, prompt, systemPrompt);

    if (mode === 'translate' && (isLastChunk || !chunkText) && novelId) {
      const textForSummary = (fullTranslatedText || resultText).slice(0, 4000);
      const summaryText = await generateWithGroq(
        groqKey,
        `အောက်ပါ အခန်း (${chapterNumber}) ၏ အဓိကအဖြစ်အပျက်နှင့် ဇာတ်ကောင်အခေါ်အဝေါ် ပြောင်းလဲမှုကို စာကြောင်း ၃ ကြောင်းဖြင့် အကျဉ်းချုပ်ပေးပါ-\n\n${textForSummary}`,
        'သင်သည် ဝတ္ထုအကျဉ်းချုပ် ရေးသားသူဖြစ်သည်။'
      );

      const updatedContext = {
        summary: `${contextData.summary ? contextData.summary + ' | ' : ''}Ch.${chapterNumber}: ${summaryText}`,
        relationships: contextData.relationships,
        tone_notes: contextData.tone_notes,
      };

      await supabase.from('novels').update({ context_memory: updatedContext }).eq('id', novelId);
    }

    return NextResponse.json({ success: true, result: resultText });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Groq ဖြင့် ဘာသာပြန်ရာတွင် အမှားဖြစ်ပွားပါသည်' },
      { status: 500 }
    );
  }
}
