import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getAdminSupabase } from '@/lib/supabase';

export const maxDuration = 60;

// Groq API ဖြင့် အလွန်မြန်ဆန်စွာ ဘာသာပြန်ပေးမည့် Function
async function generateWithGroq(groqKey: string, prompt: string, systemInstruction: string) {
  const groqModels = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  let lastErr: any = null;

  for (const model of groqModels) {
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
  throw lastErr || new Error('Groq API ခေါ်ဆို၍ မရပါ');
}

// Gemini API Backup Function
async function generateWithGemini(geminiKey: string, prompt: string, systemInstruction?: string) {
  const activeModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const ai = new GoogleGenAI({ apiKey: geminiKey });
  let lastErr: any = null;

  for (const modelName of activeModels) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: systemInstruction ? { systemInstruction } : undefined,
      });
      if (response.text) return response.text;
    } catch (err) {
      lastErr = err;
      continue;
    }
  }
  throw lastErr || new Error('Gemini API ခေါ်ဆို၍ မရပါ');
}

// Groq ကို အရင်သုံးပြီး မရမှ Gemini သို့ အလိုအလျောက် ပြောင်းပေးမည့်စနစ်
async function generateAI(
  prompt: string,
  systemInstruction: string,
  userApiKey?: string
) {
  const isUserGroq = userApiKey?.startsWith('gsk_');
  const groqKey = isUserGroq ? userApiKey : process.env.GROQ_API_KEY;
  const geminiKey = !isUserGroq && userApiKey ? userApiKey : process.env.GEMINI_API_KEY;

  if (groqKey) {
    try {
      return await generateWithGroq(groqKey, prompt, systemInstruction);
    } catch (groqErr) {
      if (!geminiKey) throw groqErr;
    }
  }

  if (geminiKey) {
    return await generateWithGemini(geminiKey, prompt, systemInstruction);
  }

  throw new Error('GROQ_API_KEY သို့မဟုတ် GEMINI_API_KEY ထည့်သွင်းပေးပါ');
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

    const resultText = await generateAI(prompt, systemPrompt, userApiKey);

    if (mode === 'translate' && (isLastChunk || !chunkText) && novelId) {
      const textForSummary = (fullTranslatedText || resultText).slice(0, 4000);
      const summaryText = await generateAI(
        `အောက်ပါ အခန်း (${chapterNumber}) ၏ အဓိကအဖြစ်အပျက်နှင့် ဇာတ်ကောင်အခေါ်အဝေါ် ပြောင်းလဲမှုကို စာကြောင်း ၃ ကြောင်းဖြင့် အကျဉ်းချုပ်ပေးပါ-\n\n${textForSummary}`,
        'သင်သည် ဝတ္ထုအကျဉ်းချုပ် ရေးသားသူဖြစ်သည်။',
        userApiKey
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
      { error: err?.message || 'AI ဘာသာပြန်ရာတွင် အမှားဖြစ်ပွားပါသည်' },
      { status: 500 }
    );
  }
}
