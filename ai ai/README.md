# စာပေနန်းတော် AI Novel Translator & Studio

## လွှင့်တင်နည်း အဆင့်ဆင့် (Deployment Guide)

1. **Supabase Setup:**
   - [Supabase](https://supabase.com) တွင် Project အသစ်ဖန်တီးပါ။
   - **SQL Editor** ထဲတွင် `supabase_setup.sql` ဖိုင်ထဲမှ ကုဒ်အားလုံးကို ကူးထည့်ပြီး **Run** နှိပ်ပါ။
   - **Project Settings -> API** မှ `Project URL`, `anon public key`, နှင့် `service_role secret key` တို့ကို မှတ်သားထားပါ။

2. **GitHub & Vercel Deployment:**
   - ဤ Folder တစ်ခုလုံးကို GitHub Repository အသစ်တစ်ခုထဲသို့ Upload တင်ပါ။
   - [Vercel](https://vercel.com) တွင် **Add New Project** နှိပ်ပြီး GitHub Repository ကို Import လုပ်ပါ။
   - **Environment Variables** တွင် အောက်ပါ ၄ ခု ထည့်ပြီး Deploy နှိပ်ပါ-
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `GEMINI_API_KEY` (Google AI Studio မှ ရသော Free API Key)

3. **Admin Account သတ်မှတ်ခြင်း:**
   - Website တွင် သင့် Gmail ဖြင့် အကောင့်တစ်ခု ဖွင့်ပါ။
   - Supabase **Table Editor -> profiles** ထဲတွင် သင့်အကောင့်၏ `role` ကို `admin` နှင့် `status` ကို `approved` ပြောင်းပေးပါ။
