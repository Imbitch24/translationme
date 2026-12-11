'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import {
  BookOpen, Sparkles, Lock, History, Shield, FolderHeart,
  PenTool, Trash2, RotateCcw, Plus, Eye, EyeOff, UserPlus, LogOut, Save,
  ChevronLeft, ChevronRight, ArrowLeft, Type
} from 'lucide-react';

export default function NovelTranslatorApp() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  const [activeTab, setActiveTab] = useState<'public' | 'reader' | 'studio' | 'writer' | 'libraries' | 'admin'>('public');

  const [publicNovels, setPublicNovels] = useState<any[]>([]);
  const [myNovels, setMyNovels] = useState<any[]>([]);
  const [libraries, setLibraries] = useState<any[]>([]);
  const [selectedNovel, setSelectedNovel] = useState<any>(null);
  const [chapters, setChapters] = useState<any[]>([]);
  const [activeChapterNum, setActiveChapterNum] = useState<number>(1);

  // Public Reader သီးသန့် State များ (Read-Only)
  const [readingNovel, setReadingNovel] = useState<any>(null);
  const [readingChapters, setReadingChapters] = useState<any[]>([]);
  const [currentReadChapter, setCurrentReadChapter] = useState<any>(null);
  const [readerFontSize, setReaderFontSize] = useState<number>(17);

  // Studio (Owner Edit Only) State များ
  const [chapterTitle, setChapterTitle] = useState('Chapter 1');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [showErrorHighlight, setShowErrorHighlight] = useState(false);
  const [customGeminiKey, setCustomGeminiKey] = useState('');

  const [termLocks, setTermLocks] = useState<any[]>([]);
  const [newSrcTerm, setNewSrcTerm] = useState('');
  const [newLockTrans, setNewLockTrans] = useState('');
  const [tmPairs, setTmPairs] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);

  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [allNovelsAdmin, setAllNovelsAdmin] = useState<any[]>([]);
  const [genEmail, setGenEmail] = useState('');
  const [generatedCreds, setGeneratedCreds] = useState<{ email: string; password: string } | null>(null);

  const [personalDraft, setPersonalDraft] = useState('');
  const [personalTitle, setPersonalTitle] = useState('');

  useEffect(() => {
    fetchPublicNovels();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) loadUserData(session.user.id);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) loadUserData(session.user.id);
      else setProfile(null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function fetchPublicNovels() {
    const { data } = await supabase
      .from('novels')
      .select('*, profiles(display_name)')
      .eq('visibility', 'public')
      .eq('admin_force_hidden', false)
      .order('updated_at', { ascending: false });
    setPublicNovels(data || []);
  }

  async function loadUserData(userId: string) {
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).single();
    setProfile(prof);

    const { data: novels } = await supabase
      .from('novels')
      .select('*')
      .eq('author_id', userId)
      .order('updated_at', { ascending: false });
    setMyNovels(novels || []);
    if (novels && novels.length > 0 && !selectedNovel) {
      selectNovelForStudio(novels[0]);
    }

    const { data: libs } = await supabase.from('libraries').select('*').eq('user_id', userId);
    setLibraries(libs || []);

    if (prof?.role === 'admin') {
      const { data: users } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      const { data: aNovels } = await supabase.from('novels').select('*, profiles(email)').order('created_at', { ascending: false });
      setAllUsers(users || []);
      setAllNovelsAdmin(aNovels || []);
    }
  }

  // Public စာဖတ်သူအတွက် Read-Only ဖွင့်ကြည့်သည့် Function
  async function openPublicReader(novel: any) {
    setReadingNovel(novel);
    const { data: chaps } = await supabase
      .from('chapters')
      .select('id, chapter_number, title, translated_content, word_count, updated_at')
      .eq('novel_id', novel.id)
      .order('chapter_number', { ascending: true });

    setReadingChapters(chaps || []);
    setCurrentReadChapter(chaps && chaps.length > 0 ? chaps[0] : null);
    setActiveTab('reader');
  }

  // Studio ထဲတွင် ကိုယ်ပိုင် Novel ကို Edit/Translate လုပ်ရန် ရွေးချယ်ခြင်း (ပိုင်ရှင်သာ ရမည်)
  async function selectNovelForStudio(novel: any) {
    if (session && novel.author_id !== session.user.id) {
      return alert('သင်သည် ဤဝတ္ထု၏ ပိုင်ရှင်မဟုတ်သောကြောင့် ပြင်ဆင်ခွင့် (Edit) မရှိပါ။');
    }
    setSelectedNovel(novel);
    const [{ data: chaps }, { data: locks }, { data: tms }] = await Promise.all([
      supabase.from('chapters').select('*').eq('novel_id', novel.id).order('chapter_number', { ascending: true }),
      supabase.from('term_locks').select('*').eq('novel_id', novel.id),
      supabase.from('translation_memory').select('*').eq('novel_id', novel.id),
    ]);
    setChapters(chaps || []);
    setTermLocks(locks || []);
    setTmPairs(tms || []);

    if (chaps && chaps.length > 0) {
      loadChapter(chaps[0]);
    } else {
      setActiveChapterNum(1);
      setChapterTitle('Chapter 1');
      setSourceText('');
      setTranslatedText('');
      setVersions([]);
    }
  }

  async function loadChapter(chap: any) {
    setActiveChapterNum(chap.chapter_number);
    setChapterTitle(chap.title);
    setSourceText(chap.source_content || '');
    setTranslatedText(chap.translated_content || '');
    const { data: vers } = await supabase
      .from('chapter_versions')
      .select('*')
      .eq('chapter_id', chap.id)
      .order('version_number', { ascending: false });
    setVersions(vers || []);
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) return alert(error.message);
      if (data.user) {
        await supabase.from('profiles').insert({
          id: data.user.id,
          email,
          display_name: email.split('@')[0],
          role: 'customer',
          status: 'pending',
          novel_quota: 5,
        });
        alert('အကောင့်ဖွင့်ပြီးပါပြီ။ Admin မှ Approve လုပ်ပေးပြီးပါက အသုံးပြုနိုင်ပါမည်။');
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) alert(error.message);
    }
  }

  async function handleCreateNovel() {
    if (!profile) return;
    if (profile.status !== 'approved' && profile.role !== 'admin') {
      return alert('သင့်အကောင့်ကို Admin မှ Approve မလုပ်ရသေးပါ (သို့) ပိတ်ထားပါသည်။');
    }
    if (profile.role === 'customer' && myNovels.length >= profile.novel_quota) {
      return alert(`သင်ဘာသာပြန်ခွင့်ရထားသော အရေအတွက် (${profile.novel_quota} ပုဒ်) ပြည့်သွားပါပြီ။ ထပ်တိုးရန် Admin ထံ ဆက်သွယ်ပါ။`);
    }

    const title = prompt('Novel အမည် ထည့်ပါ-');
    if (!title) return;

    const { data, error } = await supabase
      .from('novels')
      .insert({ author_id: profile.id, title, visibility: 'private' })
      .select()
      .single();

    if (error) return alert(error.message);
    setMyNovels([data, ...myNovels]);
    selectNovelForStudio(data);
  }

  // Timeout လုံးဝမဖြစ်စေရန် စာလုံး 2500 စီ အပိုင်းခွဲပြီး တစ်ပိုင်းချင်း ဘာသာပြန်/စာစစ်သည့် Function
  async function runAI(mode: 'translate' | 'proofread') {
    if (!selectedNovel || selectedNovel.author_id !== session?.user?.id) {
      return alert('ကိုယ်ပိုင် Novel ကိုသာ ဘာသာပြန်/စာစစ် ပြုလုပ်နိုင်ပါသည်။');
    }
    const textToProcess = mode === 'translate' ? sourceText : translatedText;
    if (!textToProcess.trim()) return alert('စာသား ထည့်သွင်းပါ');

    const paragraphs = textToProcess.split(/\n+/);
    const chunks: string[] = [];
    let current = '';
    for (const p of paragraphs) {
      if ((current + '\n' + p).length > 2500 && current.length > 0) {
        chunks.push(current.trim());
        current = p;
      } else {
        current += (current ? '\n\n' : '') + p;
      }
    }
    if (current.trim()) chunks.push(current.trim());

    setIsProcessing(true);
    let combinedResult = '';

    try {
      for (let i = 0; i < chunks.length; i++) {
        setProgressMsg(
          `${mode === 'translate' ? 'ဘာသာပြန်နေပါသည်' : 'စာစစ်နေပါသည်'}... အပိုင်း (${i + 1} / ${chunks.length})`
        );

        const isLast = i === chunks.length - 1;
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            novelId: selectedNovel.id,
            chapterNumber: activeChapterNum,
            chunkText: chunks[i],
            mode,
            userApiKey: customGeminiKey,
            isLastChunk: isLast,
            fullTranslatedText: isLast ? combinedResult : '',
          }),
        });

        const rawText = await res.text();
        let data: any;
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error(`Server တုံ့ပြန်မှု ကြာမြင့်သွားပါသည် (အပိုင်း ${i + 1}): ${rawText.slice(0, 80)}`);
        }

        if (!res.ok) throw new Error(data.error || 'Error ဖြစ်ပွားပါသည်');

        combinedResult += (combinedResult ? '\n\n' : '') + data.result;
        setTranslatedText(combinedResult);
      }

      const { data: refreshedNovel } = await supabase
        .from('novels')
        .select('*')
        .eq('id', selectedNovel.id)
        .single();
      if (refreshedNovel) setSelectedNovel(refreshedNovel);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsProcessing(false);
      setProgressMsg('');
    }
  }

  const highlightedSegments = useMemo(() => {
    if (!translatedText) return [];
    const regex = /([A-Za-z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+|[\u1000-\u109f]*[\u1039\u103a]{2,}[\u1000-\u109f]*)/g;
    return translatedText.split(regex).map((part, idx) => {
      const isError = regex.test(part);
      regex.lastIndex = 0;
      return { text: part, isError, id: idx };
    });
  }, [translatedText]);

  function cleanForeignAndTypos() {
    const cleaned = translatedText
      .replace(/[A-Za-z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, '')
      .replace(/([\u1039\u103a]){2,}/g, '$1')
      .replace(/ {2,}/g, ' ')
      .trim();
    setTranslatedText(cleaned);
    alert('တခြားဘာသာစကားများနှင့် စာလုံးပေါင်းအမှားများကို ရှင်းလင်းပြီးပါပြီ။');
  }

  async function saveChapterAndVersion() {
    if (!selectedNovel || selectedNovel.author_id !== session?.user?.id) {
      return alert('ပိုင်ရှင်သာ သိမ်းဆည်းခွင့် ရှိပါသည်။');
    }
    if (activeChapterNum < 1 || activeChapterNum > 500) {
      return alert('Chapter နံပါတ်သည် 1 မှ 500 အတွင်းသာ ဖြစ်ရပါမည်။');
    }

    const wordCount = translatedText.trim().split(/\s+/).length;
    const { data: savedChap, error } = await supabase
      .from('chapters')
      .upsert(
        {
          novel_id: selectedNovel.id,
          chapter_number: activeChapterNum,
          title: chapterTitle,
          source_content: sourceText,
          translated_content: translatedText,
          word_count: wordCount,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'novel_id,chapter_number' }
      )
      .select()
      .single();

    if (error) return alert(error.message);

    const nextVer = (versions[0]?.version_number || 0) + 1;
    await supabase.from('chapter_versions').insert({
      chapter_id: savedChap.id,
      version_number: nextVer,
      content: translatedText,
      change_note: `Version ${nextVer} (${new Date().toLocaleTimeString()})`,
    });

    const srcFirstLine = sourceText.split('\n')[0]?.trim();
    const tgtFirstLine = translatedText.split('\n')[0]?.trim();
    if (srcFirstLine && tgtFirstLine && srcFirstLine.length < 200) {
      await supabase.from('translation_memory').insert({
        novel_id: selectedNovel.id,
        source_sentence: srcFirstLine,
        translated_sentence: tgtFirstLine,
      });
    }

    alert(`Chapter ${activeChapterNum} နှင့် Version ${nextVer} ကို သိမ်းဆည်းပြီးပါပြီ။`);
    selectNovelForStudio(selectedNovel);
  }

  async function addTermLock() {
    if (!selectedNovel || !newSrcTerm || !newLockTrans) return;
    await supabase.from('term_locks').upsert({
      novel_id: selectedNovel.id,
      source_term: newSrcTerm.trim(),
      locked_translation: newLockTrans.trim(),
    });
    setNewSrcTerm('');
    setNewLockTrans('');
    selectNovelForStudio(selectedNovel);
  }

  async function createLibrary() {
    if (!profile) return;
    if (libraries.length >= 20) return alert('စာကြည့်တိုက် အများဆုံး ၂၀ ခုသာ ဖန်တီးနိုင်ပါသည်။');
    const name = prompt('စာကြည့်တိုက် အမည် ထည့်ပါ-');
    if (!name) return;
    const { error } = await supabase.from('libraries').insert({ user_id: profile.id, name });
    if (error) return alert(error.message);
    loadUserData(profile.id);
  }

  async function callAdminApi(payload: any) {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, adminId: profile.id }),
    });
    const rawText = await res.text();
    let data: any;
    try {
      data = JSON.parse(rawText);
    } catch {
      return alert(`Server Error: ${rawText.slice(0, 100)}`);
    }
    if (!res.ok) return alert(data.error);
    if (data.password) {
      setGeneratedCreds({ email: data.email, password: data.password });
    }
    loadUserData(profile.id);
  }

  const currentReadIdx = readingChapters.findIndex((c) => c.id === currentReadChapter?.id);

  return (
    <div className="min-h-screen bg-[#FDF8F5] text-[#4A4453] font-sans">
      {/* Soft Pastel Header */}
      <header className="sticky top-0 z-30 bg-[#FFFDFB]/90 backdrop-blur border-b border-[#EFE6DD] px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div
          onClick={() => setActiveTab('public')}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-[#E8DFF5] flex items-center justify-center text-[#6B5B95]">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg text-[#5C4E78]">စာပေနန်းတော် AI Translator</h1>
            <p className="text-xs text-[#8E859E]">Soft Pastel Novel Studio & Reader</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <button
            onClick={() => setActiveTab('public')}
            className={`px-3.5 py-1.5 rounded-full transition ${activeTab === 'public' || activeTab === 'reader' ? 'bg-[#E8DFF5] text-[#5C4E78] font-semibold' : 'hover:bg-[#F5EFEA]'}`}
          >
            <BookOpen className="w-4 h-4 inline mr-1" /> Public ဝတ္ထုများ
          </button>

          {session && (
            <>
              <button
                onClick={() => setActiveTab('studio')}
                className={`px-3.5 py-1.5 rounded-full transition ${activeTab === 'studio' ? 'bg-[#FCE1E4] text-[#8C4A56] font-semibold' : 'hover:bg-[#F5EFEA]'}`}
              >
                <Sparkles className="w-4 h-4 inline mr-1" /> ဘာသာပြန် Studio
              </button>
              <button
                onClick={() => setActiveTab('libraries')}
                className={`px-3.5 py-1.5 rounded-full transition ${activeTab === 'libraries' ? 'bg-[#DAEAF6] text-[#426A8C] font-semibold' : 'hover:bg-[#F5EFEA]'}`}
              >
                <FolderHeart className="w-4 h-4 inline mr-1" /> စာကြည့်တိုက် ({libraries.length}/20)
              </button>
              <button
                onClick={() => setActiveTab('writer')}
                className={`px-3.5 py-1.5 rounded-full transition ${activeTab === 'writer' ? 'bg-[#DDEDEA] text-[#3D6E66] font-semibold' : 'hover:bg-[#F5EFEA]'}`}
              >
                <PenTool className="w-4 h-4 inline mr-1" /> ကိုယ်ပိုင်စာရေးခန်း
              </button>
              {profile?.role === 'admin' && (
                <button
                  onClick={() => setActiveTab('admin')}
                  className={`px-3.5 py-1.5 rounded-full transition ${activeTab === 'admin' ? 'bg-[#FCF4DD] text-[#8A6D2F] font-semibold' : 'hover:bg-[#F5EFEA]'}`}
                >
                  <Shield className="w-4 h-4 inline mr-1" /> Admin Panel
                </button>
              )}
              <button
                onClick={() => supabase.auth.signOut()}
                className="px-3 py-1.5 rounded-full bg-[#F3ECE7] text-[#7A6F7D] hover:bg-[#E7DDD6]"
                title="Logout"
              >
                <LogOut className="w-4 h-4 inline" />
              </button>
            </>
          )}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {/* 1. PUBLIC NOVELS LIST */}
        {activeTab === 'public' && (
          <div className="space-y-8">
            {!session && (
              <div className="bg-gradient-to-r from-[#E8DFF5]/60 via-[#FCE1E4]/50 to-[#DAEAF6]/60 rounded-3xl p-6 border border-[#EFE6DD] flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <h2 className="text-xl font-bold text-[#5C4E78]">ကိုယ်ပိုင် Novel များ ဘာသာပြန်ရန် အကောင့်ဝင်ပါ</h2>
                  <p className="text-sm text-[#6E657A] mt-1">
                    စာဖတ်သူများအနေဖြင့် Public ဝတ္ထုများကို အကောင့်မလိုဘဲ လွတ်လပ်စွာ ဖတ်ရှုနိုင်ပါသည်။
                  </p>
                </div>
                <form onSubmit={handleAuth} className="flex flex-wrap gap-2 bg-white/80 p-3 rounded-2xl shadow-sm">
                  <input
                    type="email"
                    placeholder="Gmail လိပ်စာ"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E6DCE8] text-sm outline-none"
                    required
                  />
                  <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E6DCE8] text-sm outline-none"
                    required
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#9B89B3] text-white text-sm font-medium hover:bg-[#8774A1]">
                    {isSignUp ? 'အကောင့်ဖွင့်မည်' : 'ဝင်မည်'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSignUp(!isSignUp)}
                    className="text-xs text-[#6B5B95] underline px-2"
                  >
                    {isSignUp ? 'Login ပြန်ဝင်ရန်' : 'အကောင့်သစ်ဖွင့်ရန်'}
                  </button>
                </form>
              </div>
            )}

            <div>
              <h2 className="text-lg font-bold text-[#5C4E78] mb-4">Public တင်ထားသော ဝတ္ထုများ</h2>
              {publicNovels.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-[#EFE6DD] text-[#8E859E]">
                  Public တင်ထားသော ဝတ္ထု မရှိသေးပါ။
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {publicNovels.map((novel) => (
                    <div key={novel.id} className="bg-white rounded-2xl p-5 border border-[#EFE6DD] shadow-sm hover:shadow-md transition flex flex-col justify-between">
                      <div>
                        <span className="text-xs px-2.5 py-1 rounded-full bg-[#DDEDEA] text-[#3D6E66]">Public Fic (Read Only)</span>
                        <h3 className="font-bold text-base mt-3 text-[#4A4453]">{novel.title}</h3>
                        <p className="text-xs text-[#8E859E] mt-1">ဘာသာပြန်သူ: {novel.profiles?.display_name || 'Member'}</p>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={() => openPublicReader(novel)}
                          className="flex-1 py-2 rounded-xl bg-[#E8DFF5] text-[#5C4E78] text-sm font-medium hover:bg-[#DDD0F0]"
                        >
                          ဖတ်ရှုမည်
                        </button>
                        {session?.user?.id === novel.author_id && (
                          <button
                            onClick={() => {
                              selectNovelForStudio(novel);
                              setActiveTab('studio');
                            }}
                            className="px-3 py-2 rounded-xl bg-[#FCE1E4] text-[#8C4A56] text-xs font-semibold"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. READ-ONLY PUBLIC READER VIEW (စာဖတ်သူသီးသန့် — Edit လုံးဝလုပ်မရပါ) */}
        {activeTab === 'reader' && readingNovel && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab('public')}
                className="px-3 py-1.5 rounded-xl bg-[#F5EFEA] text-[#5C4E78] text-sm font-medium flex items-center gap-1"
              >
                <ArrowLeft className="w-4 h-4" /> ဝတ္ထုစာရင်းသို့ ပြန်သွားမည်
              </button>

              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-[#8E859E]" />
                <button
                  onClick={() => setReaderFontSize((s) => Math.max(14, s - 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#FDF8F5] border border-[#E6DCE8] text-xs font-bold"
                >
                  A-
                </button>
                <span className="text-xs text-[#8E859E]">{readerFontSize}px</span>
                <button
                  onClick={() => setReaderFontSize((s) => Math.min(24, s + 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#FDF8F5] border border-[#E6DCE8] text-xs font-bold"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-6 md:p-10 border border-[#EFE6DD] shadow-sm space-y-6">
              <div className="border-b border-[#F5EFEA] pb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#DDEDEA] text-[#3D6E66]">စာဖတ်သူ မြင်ကွင်း (Read Only)</span>
                  <h2 className="text-2xl font-bold text-[#5C4E78] mt-2">{readingNovel.title}</h2>
                  <p className="text-xs text-[#8E859E] mt-1">ဘာသာပြန်သူ: {readingNovel.profiles?.display_name || 'Member'}</p>
                </div>

                {readingChapters.length > 0 && (
                  <select
                    value={currentReadChapter?.id || ''}
                    onChange={(e) => {
                      const found = readingChapters.find((c) => c.id === e.target.value);
                      if (found) setCurrentReadChapter(found);
                    }}
                    className="px-3 py-2 rounded-xl border border-[#E6DCE8] bg-[#FDF8F5] text-sm"
                  >
                    {readingChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chapter {c.chapter_number}: {c.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {currentReadChapter ? (
                <article className="space-y-4">
                  <h3 className="text-lg font-bold text-[#4A4453]">
                    Chapter {currentReadChapter.chapter_number} — {currentReadChapter.title}
                  </h3>
                  <div
                    style={{ fontSize: `${readerFontSize}px` }}
                    className="leading-loose text-[#3D3745] whitespace-pre-wrap select-text"
                  >
                    {currentReadChapter.translated_content || 'ဤအခန်းတွင် စာသား မထည့်သွင်းရသေးပါ။'}
                  </div>
                </article>
              ) : (
                <p className="text-center py-10 text-[#8E859E]">ဤဝတ္ထုတွင် တင်ထားသော အခန်း မရှိသေးပါ။</p>
              )}

              {readingChapters.length > 1 && (
                <div className="pt-6 border-t border-[#F5EFEA] flex justify-between items-center">
                  <button
                    disabled={currentReadIdx <= 0}
                    onClick={() => setCurrentReadChapter(readingChapters[currentReadIdx - 1])}
                    className="px-4 py-2 rounded-xl bg-[#E8DFF5] text-[#5C4E78] text-sm font-medium disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" /> ယခင်အခန်း
                  </button>
                  <span className="text-xs text-[#8E859E]">
                    အခန်း {currentReadIdx + 1} / {readingChapters.length}
                  </span>
                  <button
                    disabled={currentReadIdx >= readingChapters.length - 1}
                    onClick={() => setCurrentReadChapter(readingChapters[currentReadIdx + 1])}
                    className="px-4 py-2 rounded-xl bg-[#E8DFF5] text-[#5C4E78] text-sm font-medium disabled:opacity-40 flex items-center gap-1"
                  >
                    နောက်တစ်ခန်း <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. TRANSLATOR STUDIO (ပိုင်ရှင် ကိုယ်ပိုင် Novel များကိုသာ Edit/Translate လုပ်ခွင့်ရှိသည်) */}
        {activeTab === 'studio' && session && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#5C4E78]">
                    ကျွန်ုပ်၏ Novel များ ({myNovels.length}/{profile?.role === 'admin' ? '∞' : profile?.novel_quota})
                  </span>
                  <button
                    onClick={handleCreateNovel}
                    className="px-3 py-1 rounded-lg bg-[#FCE1E4] text-[#8C4A56] text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Novel သစ်
                  </button>
                </div>

                <select
                  value={selectedNovel?.id || ''}
                  onChange={(e) => {
                    const found = myNovels.find((n) => n.id === e.target.value);
                    if (found) selectNovelForStudio(found);
                  }}
                  className="w-full p-2 rounded-xl border border-[#E6DCE8] bg-[#FDF8F5] text-sm"
                >
                  {myNovels.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title} ({n.visibility === 'public' ? 'Public' : 'Private'})
                    </option>
                  ))}
                </select>

                {selectedNovel && (
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      onClick={async () => {
                        const nextVis = selectedNovel.visibility === 'public' ? 'private' : 'public';
                        await supabase.from('novels').update({ visibility: nextVis }).eq('id', selectedNovel.id);
                        loadUserData(profile.id);
                        fetchPublicNovels();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#DAEAF6] text-[#426A8C] font-medium"
                    >
                      {selectedNovel.visibility === 'public' ? <Eye className="w-3.5 h-3.5 inline mr-1" /> : <EyeOff className="w-3.5 h-3.5 inline mr-1" />}
                      လက်ရှိ: {selectedNovel.visibility.toUpperCase()} (ပြောင်းရန်နှိပ်ပါ)
                    </button>
                  </div>
                )}

                {chapters.length > 0 && (
                  <div className="pt-2 border-t border-[#F5EFEA]">
                    <p className="text-xs font-semibold text-[#8E859E] mb-1">သိမ်းထားသော Chapters ({chapters.length}/500):</p>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {chapters.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => loadChapter(c)}
                          className={`px-2 py-0.5 rounded text-xs ${activeChapterNum === c.chapter_number ? 'bg-[#9B89B3] text-white' : 'bg-[#F5EFEA] text-[#5C4E78]'}`}
                        >
                          Ch.{c.chapter_number}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] space-y-3">
                <h3 className="text-sm font-bold text-[#5C4E78] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#9B89B3]" /> Character & Term Lock
                </h3>
                <div className="flex gap-1.5">
                  <input
                    placeholder="မူရင်း (ဥပမာ- 魏无羡)"
                    value={newSrcTerm}
                    onChange={(e) => setNewSrcTerm(e.target.value)}
                    className="w-1/2 px-2.5 py-1.5 rounded-lg border border-[#E6DCE8] text-xs"
                  />
                  <input
                    placeholder="မြန်မာ (ဥပမာ- ဝေ့ဝူရှန့်)"
                    value={newLockTrans}
                    onChange={(e) => setNewLockTrans(e.target.value)}
                    className="w-1/2 px-2.5 py-1.5 rounded-lg border border-[#E6DCE8] text-xs"
                  />
                  <button onClick={addTermLock} className="px-2.5 py-1.5 rounded-lg bg-[#E8DFF5] text-[#5C4E78] text-xs font-bold">
                    +
                  </button>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {termLocks.map((t) => (
                    <div key={t.id} className="flex justify-between items-center text-xs bg-[#FDF8F5] px-2.5 py-1.5 rounded-lg">
                      <span>{t.source_term} → <b>{t.locked_translation}</b></span>
                      <button
                        onClick={async () => {
                          await supabase.from('term_locks').delete().eq('id', t.id);
                          selectNovelForStudio(selectedNovel);
                        }}
                        className="text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] space-y-2">
                <h3 className="text-sm font-bold text-[#5C4E78]">Chapter Context Memory (Ch.1 → Ch.500)</h3>
                <p className="text-xs text-[#6E657A] bg-[#FCF4DD]/60 p-2.5 rounded-xl max-h-28 overflow-y-auto">
                  {selectedNovel?.context_memory?.summary || 'ဘာသာပြန်ပြီးသည်နှင့် ဇာတ်ကြောင်းနှင့် ဆက်ဆံရေး မှတ်စုများ အလိုအလျောက် ပေါ်လာပါမည်။'}
                </p>
                <p className="text-xs text-[#8E859E]">Translation Memory သိမ်းထားသော စာကြောင်းတွဲ: {tmPairs.length} ခု</p>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] space-y-2">
                <h3 className="text-sm font-bold text-[#5C4E78] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#9B89B3]" /> Version History
                </h3>
                <div className="max-h-32 overflow-y-auto space-y-1.5">
                  {versions.map((v) => (
                    <div key={v.id} className="flex items-center justify-between text-xs bg-[#FDF8F5] p-2 rounded-lg">
                      <span>{v.change_note}</span>
                      <button
                        onClick={() => setTranslatedText(v.content)}
                        className="px-2 py-0.5 rounded bg-[#DDEDEA] text-[#3D6E66] flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> ပြန်ယူမည်
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold">Chapter (1-500):</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={activeChapterNum}
                    onChange={(e) => setActiveChapterNum(Number(e.target.value))}
                    className="w-20 px-2.5 py-1 rounded-lg border border-[#E6DCE8] text-sm"
                  />
                  <input
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    placeholder="Chapter Title"
                    className="px-3 py-1 rounded-lg border border-[#E6DCE8] text-sm"
                  />
                </div>
                <input
                  type="password"
                  placeholder="Optional: ကိုယ်ပိုင် Gemini API Key"
                  value={customGeminiKey}
                  onChange={(e) => setCustomGeminiKey(e.target.value)}
                  className="px-3 py-1 rounded-lg border border-[#E6DCE8] text-xs w-56"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={isProcessing}
                  onClick={() => runAI('translate')}
                  className="px-4 py-2 rounded-xl bg-[#9B89B3] text-white text-sm font-medium hover:bg-[#8774A1] disabled:opacity-50"
                >
                  ၁။ AI ဘာသာပြန်မည် (10,000+ Words)
                </button>
                <button
                  disabled={isProcessing}
                  onClick={() => runAI('proofread')}
                  className="px-4 py-2 rounded-xl bg-[#DAEAF6] text-[#426A8C] text-sm font-medium hover:bg-[#CBE0F0]"
                >
                  ၂။ AI စာစစ်မည်
                </button>
                <button
                  onClick={() => setShowErrorHighlight(!showErrorHighlight)}
                  className="px-4 py-2 rounded-xl bg-[#FCE1E4] text-[#8C4A56] text-sm font-medium"
                >
                  ၃။ အမှား/ဘာသာခြား အနီနဲ့ပြ ({showErrorHighlight ? 'ပိတ်ရန်' : 'ဖွင့်ရန်'})
                </button>
                <button
                  onClick={cleanForeignAndTypos}
                  className="px-4 py-2 rounded-xl bg-[#FCF4DD] text-[#8A6D2F] text-sm font-medium"
                >
                  ၄။ အမှား/ဘာသာခြား ဖြုတ်မည်
                </button>
                <button
                  onClick={saveChapterAndVersion}
                  className="px-4 py-2 rounded-xl bg-[#DDEDEA] text-[#3D6E66] text-sm font-semibold ml-auto flex items-center gap-1"
                >
                  <Save className="w-4 h-4" /> သိမ်းမည်
                </button>
              </div>

              {progressMsg && (
                <div className="p-3 rounded-xl bg-[#E8DFF5] text-[#5C4E78] text-xs font-medium animate-pulse">
                  {progressMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD]">
                  <div className="flex justify-between text-xs text-[#8E859E] mb-2">
                    <span>မူရင်းစာသား (Source Text)</span>
                    <span>စာလုံးရေ: {sourceText.length}</span>
                  </div>
                  <textarea
                    rows={18}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    placeholder="စာလုံးရေ 10,000 ကျော်အထိ ထည့်သွင်းနိုင်ပါသည်..."
                    className="w-full text-sm leading-relaxed outline-none resize-none bg-transparent"
                  />
                </div>

                <div className="bg-white rounded-2xl p-4 border border-[#EFE6DD]">
                  <div className="flex justify-between text-xs text-[#8E859E] mb-2">
                    <span>မြန်မာဘာသာပြန် (Translated Output)</span>
                    <span>စာလုံးရေ: {translatedText.length}</span>
                  </div>

                  {showErrorHighlight ? (
                    <div className="h-[430px] overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap p-2 rounded-xl bg-[#FDF8F5]">
                      {highlightedSegments.map((seg) =>
                        seg.isError ? (
                          <span key={seg.id} className="bg-red-200 text-red-800 font-bold px-1 rounded underline decoration-red-600">
                            {seg.text}
                          </span>
                        ) : (
                          <span key={seg.id}>{seg.text}</span>
                        )
                      )}
                    </div>
                  ) : (
                    <textarea
                      rows={18}
                      value={translatedText}
                      onChange={(e) => setTranslatedText(e.target.value)}
                      placeholder="ဘာသာပြန်ရလဒ် ဤနေရာတွင် ပေါ်လာပါမည်..."
                      className="w-full text-sm leading-relaxed outline-none resize-none bg-transparent"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. CUSTOM LIBRARIES (Max 20) */}
        {activeTab === 'libraries' && session && (
          <div className="bg-white rounded-3xl p-6 border border-[#EFE6DD] space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#5C4E78]">ကိုယ်ပိုင် စာကြည့်တိုက်များ ({libraries.length} / 20)</h2>
                <p className="text-xs text-[#8E859E]">မိမိနှစ်သက်ရာ အမည်ဖြင့် စာကြည့်တိုက် အများဆုံး ၂၀ ခုအထိ ဖန်တီးစုဆောင်းနိုင်ပါသည်။</p>
              </div>
              <button onClick={createLibrary} className="px-4 py-2 rounded-xl bg-[#DAEAF6] text-[#426A8C] text-sm font-semibold">
                + စာကြည့်တိုက်သစ် ဖန်တီးမည်
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {libraries.map((lib) => (
                <div key={lib.id} className="p-4 rounded-2xl bg-[#FDF8F5] border border-[#EFE6DD] flex justify-between items-center">
                  <span className="font-semibold text-sm text-[#4A4453]">{lib.name}</span>
                  <button
                    onClick={async () => {
                      await supabase.from('libraries').delete().eq('id', lib.id);
                      loadUserData(profile.id);
                    }}
                    className="text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. PERSONAL WRITER */}
        {activeTab === 'writer' && session && (
          <div className="bg-white rounded-3xl p-6 border border-[#EFE6DD] space-y-4">
            <h2 className="text-lg font-bold text-[#5C4E78]">ကိုယ်ပိုင် စာရေးခန်း (Personal Writing Pad)</h2>
            <input
              placeholder="ဝတ္ထု / မှတ်စု ခေါင်းစဉ်..."
              value={personalTitle}
              onChange={(e) => setPersonalTitle(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#E6DCE8] text-sm"
            />
            <textarea
              rows={14}
              placeholder="သင့်ကိုယ်ပိုင် ဇာတ်လမ်းများကို ဤနေရာတွင် လွတ်လပ်စွာ ရေးသားနိုင်ပါသည်..."
              value={personalDraft}
              onChange={(e) => setPersonalDraft(e.target.value)}
              className="w-full p-4 rounded-2xl border border-[#E6DCE8] text-sm leading-relaxed"
            />
            <button
              onClick={async () => {
                if (!personalTitle) return alert('ခေါင်းစဉ်ထည့်ပါ');
                await supabase.from('novels').insert({
                  author_id: profile.id,
                  title: personalTitle,
                  description: personalDraft,
                  visibility: 'private',
                });
                alert('ကိုယ်ပိုင်စာမူကို Private Novel အဖြစ် သိမ်းဆည်းပြီးပါပြီ။');
                loadUserData(profile.id);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#DDEDEA] text-[#3D6E66] text-sm font-semibold"
            >
              ကိုယ်ပိုင်စာမူ သိမ်းဆည်းမည်
            </button>
          </div>
        )}

        {/* 6. ADMIN PANEL */}
        {activeTab === 'admin' && profile?.role === 'admin' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-[#EFE6DD] space-y-4">
              <h2 className="text-lg font-bold text-[#5C4E78] flex items-center gap-2">
                <UserPlus className="w-5 h-5" /> Customer Account ဖွင့်ပေးခြင်း (Gmail 1 ခု = Password 1 ခု Generate)
              </h2>
              <div className="flex flex-wrap gap-3">
                <input
                  type="email"
                  placeholder="Customer Gmail ထည့်ပါ..."
                  value={genEmail}
                  onChange={(e) => setGenEmail(e.target.value)}
                  className="px-4 py-2 rounded-xl border border-[#E6DCE8] text-sm w-72"
                />
                <button
                  onClick={() => callAdminApi({ action: 'generate_account', email: genEmail })}
                  className="px-5 py-2 rounded-xl bg-[#9B89B3] text-white text-sm font-medium"
                >
                  Password Generate လုပ်ပြီး Account ဖွင့်မည်
                </button>
              </div>
              {generatedCreds && (
                <div className="p-4 rounded-2xl bg-[#DDEDEA] text-[#2D5952] text-sm">
                  <p><b>အကောင့်ဖွင့်ပြီးပါပြီ (Customer ထံ ပို့ပေးရန်):</b></p>
                  <p>Gmail: <code className="bg-white px-2 py-0.5 rounded">{generatedCreds.email}</code></p>
                  <p>Password: <code className="bg-white px-2 py-0.5 rounded">{generatedCreds.password}</code></p>
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl p-6 border border-[#EFE6DD] overflow-x-auto">
              <h2 className="text-lg font-bold text-[#5C4E78] mb-4">Customer Account များ ထိန်းချုပ်ရန်</h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE6DD] text-[#8E859E]">
                    <th className="py-2">Gmail</th>
                    <th>Status</th>
                    <th>Quota (အပုဒ်ရေ)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers.map((u) => (
                    <tr key={u.id} className="border-b border-[#F7F1EC]">
                      <td className="py-3 font-medium">{u.email} ({u.role})</td>
                      <td>
                        <span className="px-2.5 py-0.5 rounded-full text-xs bg-[#E8DFF5]">{u.status}</span>
                      </td>
                      <td>{u.role === 'admin' ? 'Unlimited' : `${u.novel_quota} ပုဒ်`}</td>
                      <td className="flex flex-wrap gap-1.5 py-2">
                        <button
                          onClick={() => callAdminApi({ action: 'update_user_status', targetUserId: u.id, status: 'approved' })}
                          className="px-2.5 py-1 rounded-lg bg-[#DDEDEA] text-[#3D6E66] text-xs"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => callAdminApi({ action: 'add_quota_5', targetUserId: u.id })}
                          className="px-2.5 py-1 rounded-lg bg-[#DAEAF6] text-[#426A8C] text-xs font-semibold"
                        >
                          +5 ပုဒ် ထပ်ဖွင့်ပေးမည်
                        </button>
                        <button
                          onClick={() => callAdminApi({ action: 'update_user_status', targetUserId: u.id, status: 'banned' })}
                          className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs"
                        >
                          Ban
                        </button>
                        <button
                          onClick={() => callAdminApi({ action: 'update_user_status', targetUserId: u.id, status: 'closed' })}
                          className="px-2.5 py-1 rounded-lg bg-gray-200 text-gray-700 text-xs"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-3xl p-6 border border-[#EFE6DD] overflow-x-auto">
              <h2 className="text-lg font-bold text-[#5C4E78] mb-4">Novel အားလုံး ထိန်းချုပ်ရန် (Public & Private အားလုံး)</h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE6DD] text-[#8E859E]">
                    <th className="py-2">Novel အမည်</th>
                    <th>ပိုင်ရှင်</th>
                    <th>Visibility</th>
                    <th>Admin Control</th>
                  </tr>
                </thead>
                <tbody>
                  {allNovelsAdmin.map((n) => (
                    <tr key={n.id} className="border-b border-[#F7F1EC]">
                      <td className="py-3 font-medium">{n.title}</td>
                      <td>{n.profiles?.email}</td>
                      <td>{n.visibility} {n.admin_force_hidden ? '(Admin ပိတ်ထား)' : ''}</td>
                      <td className="py-2 flex gap-2">
                        <button
                          onClick={() => callAdminApi({ action: 'toggle_novel_visibility', novelId: n.id, forceHidden: true })}
                          className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs"
                        >
                          Close / Hide
                        </button>
                        <button
                          onClick={() => callAdminApi({ action: 'toggle_novel_visibility', novelId: n.id, forceHidden: false })}
                          className="px-2.5 py-1 rounded-lg bg-[#DDEDEA] text-[#3D6E66] text-xs"
                        >
                          Public Again
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
