import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getAdminSupabase } from '@/lib/supabase';

// Vercel Hobby Plan အတွက် အများဆုံး 60 စက္ကန့်အထိ ခွင့်ပြုရန်
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { novelId, chapterNumber, chunkText, mode, userApiKey, isLastChunk, fullTranslatedText } = await req.json();

    const apiKey = userApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Gemini API Key ထည့်သွင်းပေးပါ' }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey });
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
        ? `အောက်ပါ မြန်မာဘာသာပြန်စာသားကို စာလုံးပေါင်းမှားများ ပြင်ဆင်ပြီး ကျန်နေသော တခြားဘာသာစကားများကို မြန်မာလို အချောသတ် ပြန်ပြင်ပေးပါ (စာသားသက်သက်သာ ပြန်ပေးပါ)-\n\n${chunkText}`
        : `အောက်ပါ ဝတ္ထုစာပိုဒ်ကို မြန်မာဘာသာသို့ သဘာဝကျကျ ဘာသာပြန်ပေးပါ (ဘာသာပြန်စာသက်သက်သာ ပြန်ပေးပါ)-\n\n${chunkText}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { systemInstruction: systemPrompt },
    });

    const resultText = response.text || '';

    // နောက်ဆုံးအပိုင်း ပြီးသွားမှသာ Chapter Context Memory ကို Update လုပ်မည်
    if (mode === 'translate' && isLastChunk && novelId) {
      const textForSummary = (fullTranslatedText || resultText).slice(0, 4000);
      const summaryRes = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `အောက်ပါ အခန်း (${chapterNumber}) ၏ အဓိကအဖြစ်အပျက်နှင့် ဇာတ်ကောင်အခေါ်အဝေါ် ပြောင်းလဲမှုကို စာကြောင်း ၃ ကြောင်းဖြင့် အကျဉ်းချုပ်ပေးပါ-\n\n${textForSummary}`,
      });

      const updatedContext = {
        summary: `${contextData.summary ? contextData.summary + ' | ' : ''}Ch.${chapterNumber}: ${summaryRes.text}`,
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
