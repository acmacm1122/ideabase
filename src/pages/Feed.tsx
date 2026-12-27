import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import { Retry } from '../components/ProtectedRoute';
import type { IdeaPreview } from '../types/database';

export const PREVIEW = 'id,slug,title,summary,capital_range,est_profit,time_needed,level_label,location_note,tags,category,cover_image_url,status,created_at';
export function Cover({ src }: { src: string | null }) {
  const [bad, setBad] = useState(false);
  return <div className="story-cover">{src && !bad ? <img src={src} alt="" loading="lazy" onError={() => setBad(true)} /> : <div className="cover-placeholder"><img src="/ideabase-mark.svg" alt=""/><small>IDEABASE BUSINESS RESEARCH</small></div>}</div>;
}
export function Story({ idea }: { idea: IdeaPreview }) {
  const go = useNavigate();
  return <article className="reader-card"><button className="reader-cover" onClick={() => go(`/idea/${idea.slug}`)} aria-label={`${idea.title} ဖတ်ရန်`}><Cover src={idea.cover_image_url}/></button><div className="reader-card-body"><div className="reader-card-meta"><span>{idea.category || 'Business'}</span><span>{new Date(idea.created_at).toLocaleDateString('my-MM',{year:'numeric',month:'short',day:'numeric'})}</span></div><h2><button className="reader-title" onClick={() => go(`/idea/${idea.slug}`)}>{idea.title}</button></h2><p>{idea.summary}</p><div className="reader-card-foot"><span>{idea.capital_range ? `အရင်းအနှီး · ${idea.capital_range}` : 'အသေးစိတ် လုပ်ငန်းသုတေသန'}</span><button onClick={() => go(`/idea/${idea.slug}`)}>ဖတ်ရန် <b>↗</b></button></div></div></article>;
}
export default function Feed() {
  const [ideas, setIdeas] = useState<IdeaPreview[]>(); const [error, setError] = useState('');
  const [query, setQuery] = useState(''); const [category, setCategory] = useState('အားလုံး');
  async function load() { setError(''); const { data, error } = await supabase.from('ideas').select(PREVIEW).eq('status', 'published').order('created_at', { ascending: false }); if (error) setError(errorText(error, T.load)); else setIdeas((data ?? []) as IdeaPreview[]); }
  useEffect(() => { void load(); }, []);
  const categories = useMemo(() => ['အားလုံး', ...Array.from(new Set((ideas ?? []).map(i => i.category).filter(Boolean)))], [ideas]);
  const filtered = useMemo(() => (ideas ?? []).filter(i => (category === 'အားလုံး' || i.category === category) && `${i.title} ${i.summary} ${i.tags?.join(' ')}`.toLowerCase().includes(query.toLowerCase())), [ideas, category, query]);
  return <main className="reader-home">
    <section className="reader-banner"><div className="reader-banner-top"><span>IDEABASE MEMBER LIBRARY</span><span>မြန်မာ့စီးပွားရေး အတွေးအခေါ်နှင့် သုတေသန</span></div><h1>လုပ်ငန်းစတင်ဖို့<br/><em>အချက်အလက်မှန်ကန်ဖို့လိုတယ်။</em></h1><p>လုပ်ငန်းအကြံဉာဏ်တစ်ခုချင်းစီကို ဈေးကွက်၊ အရင်းအနှီး၊ ဝင်ငွေပုံစံနှင့် လက်တွေ့လုပ်ဆောင်ရမည့် အဆင့်များအထိ လေ့လာဖတ်ရှုပါ။</p><div className="reader-banner-bottom"><span>FOUNDED BY AMEMEHTUN</span><span>{ideas?.length ?? '—'} PUBLISHED REPORTS</span></div></section>
    <section className="reader-library"><div className="reader-library-heading"><div><span className="wp-eyebrow">THE MEMBER LIBRARY</span><h2>လုပ်ငန်းသုတေသနများ</h2></div><label className="reader-search"><span>⌕</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="လုပ်ငန်းအမျိုးအစား၊ ခေါင်းစဉ် ရှာရန်…" aria-label="ဆောင်းပါးရှာရန်"/></label></div>
      <div className="reader-categories" aria-label="အမျိုးအစား စစ်ထုတ်ရန်">{categories.map(c => <button key={c} className={category === c ? 'selected' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div>
      {error && <Retry text={error} onRetry={load}/>} {!ideas && !error && <p className="reader-empty">ဆောင်းပါးများကို ဖွင့်နေသည်…</p>}
      {ideas && filtered.length === 0 && <div className="reader-empty"><strong>ရှာဖွေမှုနှင့် ကိုက်ညီသော ဆောင်းပါးမရှိပါ။</strong><p>အခြားစကားလုံးဖြင့် ရှာဖွေပါ။</p></div>}
      {filtered.length > 0 && <><div className="reader-results"><span>{filtered.length} ARTICLES</span><span>အသေးစိတ်ဖတ်ရှုရန် ဆောင်းပါးတစ်ပုဒ်ကို ရွေးချယ်ပါ</span></div><div className="reader-grid">{filtered.map(i => <Story key={i.id} idea={i}/>)}</div></>}
    </section>
    <aside className="reader-note"><img src="/ideabase-mark.svg" alt="IDEABASE"/><div><strong>IDEABASE သုတေသနစံနှုန်း</strong><p>အမြတ်အာမခံချက်မဟုတ်ပါ။ အရင်းအနှီးမထည့်မီ ဈေးကွက်၊ ကုန်ကျစရိတ်နှင့် ဖောက်သည်လိုအပ်ချက်ကို ကိုယ်တိုင်အတည်ပြုပါ။</p></div></aside>
  </main>;
}
