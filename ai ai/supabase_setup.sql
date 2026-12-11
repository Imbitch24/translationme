-- Supabase SQL Editor ထဲတွင် ကူးထည့်ပြီး Run နှိပ်ပါ

CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  role TEXT DEFAULT 'customer' CHECK (role IN ('admin', 'customer')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'banned', 'closed')),
  novel_quota INT DEFAULT 5,
  novels_created INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.libraries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.novels (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  library_id UUID REFERENCES public.libraries(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  source_lang TEXT DEFAULT 'Chinese',
  target_lang TEXT DEFAULT 'Burmese',
  visibility TEXT DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
  admin_force_hidden BOOLEAN DEFAULT FALSE,
  context_memory JSONB DEFAULT '{"summary": "", "relationships": "", "tone_notes": ""}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.term_locks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  novel_id UUID REFERENCES public.novels(id) ON DELETE CASCADE NOT NULL,
  source_term TEXT NOT NULL,
  locked_translation TEXT NOT NULL,
  category TEXT DEFAULT 'character' CHECK (category IN ('character', 'term')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(novel_id, source_term)
);

CREATE TABLE public.translation_memory (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  novel_id UUID REFERENCES public.novels(id) ON DELETE CASCADE NOT NULL,
  source_sentence TEXT NOT NULL,
  translated_sentence TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.chapters (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  novel_id UUID REFERENCES public.novels(id) ON DELETE CASCADE NOT NULL,
  chapter_number INT NOT NULL CHECK (chapter_number BETWEEN 1 AND 500),
  title TEXT NOT NULL,
  source_content TEXT,
  translated_content TEXT,
  word_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(novel_id, chapter_number)
);

CREATE TABLE public.chapter_versions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE NOT NULL,
  version_number INT NOT NULL,
  content TEXT NOT NULL,
  change_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_novels_visibility ON public.novels(visibility, admin_force_hidden);
CREATE INDEX idx_chapters_novel_id ON public.chapters(novel_id, chapter_number);
CREATE INDEX idx_tm_novel_id ON public.translation_memory(novel_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.novels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_versions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION is_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE POLICY "Profiles read own or admin" ON public.profiles FOR SELECT USING (id = auth.uid() OR is_admin());
CREATE POLICY "Profiles insert own" ON public.profiles FOR INSERT WITH CHECK (id = auth.uid() OR is_admin());
CREATE POLICY "Profiles update admin" ON public.profiles FOR UPDATE USING (is_admin());

CREATE POLICY "Libraries own" ON public.libraries FOR ALL USING (user_id = auth.uid());
CREATE POLICY "Term locks own" ON public.term_locks FOR ALL USING (
  EXISTS (SELECT 1 FROM public.novels n WHERE n.id = term_locks.novel_id AND (n.author_id = auth.uid() OR is_admin()))
);
CREATE POLICY "TM own" ON public.translation_memory FOR ALL USING (
  EXISTS (SELECT 1 FROM public.novels n WHERE n.id = translation_memory.novel_id AND (n.author_id = auth.uid() OR is_admin()))
);
CREATE POLICY "Versions own" ON public.chapter_versions FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.chapters c JOIN public.novels n ON n.id = c.novel_id
    WHERE c.id = chapter_versions.chapter_id AND (n.author_id = auth.uid() OR is_admin())
  )
);

CREATE POLICY "Read public or own or admin novels" ON public.novels
FOR SELECT USING (
  (visibility = 'public' AND admin_force_hidden = FALSE)
  OR author_id = auth.uid()
  OR is_admin()
);

CREATE POLICY "Manage own or admin novels" ON public.novels
FOR ALL USING (author_id = auth.uid() OR is_admin());

CREATE POLICY "Read allowed chapters" ON public.chapters
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.novels n
    WHERE n.id = chapters.novel_id
    AND ((n.visibility = 'public' AND n.admin_force_hidden = FALSE) OR n.author_id = auth.uid() OR is_admin())
  )
);

CREATE POLICY "Manage allowed chapters" ON public.chapters
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.novels n
    WHERE n.id = chapters.novel_id AND (n.author_id = auth.uid() OR is_admin())
  )
);

CREATE OR REPLACE FUNCTION check_library_limit() RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.libraries WHERE user_id = NEW.user_id) >= 20 THEN
    RAISE EXCEPTION 'စာကြည့်တိုက် အများဆုံး ၂၀ ခုသာ ဖန်တီးနိုင်ပါသည်။';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_library_limit
BEFORE INSERT ON public.libraries
FOR EACH ROW EXECUTE FUNCTION check_library_limit();
