import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import { Article, toMarkdown } from '../pages/IdeaDetail';
import type { Idea } from '../types/database';

const blank = {
  id: '', title: '', slug: '', category: 'အသေးစားလုပ်ငန်း', summary: '',
  capital_range: '', est_profit: '', time_needed: '', level_label: 'အလယ်အလတ်',
  location_note: 'မြန်မာနိုင်ငံ', cover_image_url: '', tags: '', status: 'draft',
  md: `## လုပ်ငန်းအကျဉ်း\n\nဒီလုပ်ငန်းက ဘာလဲ။ ဘယ်လိုတန်ဖိုးပေးနိုင်သလဲ။\n\n## ဖောက်သည်ပြဿနာ\n\nဘယ်သူတွေမှာ ဘယ်လိုပြဿနာရှိသလဲ။\n\n## ဈေးကွက်အခွင့်အလမ်း\n\nဈေးကွက်အရွယ်အစား၊ ဝယ်လိုအားနှင့် အချိန်အခါကို ရှင်းပြပါ။\n\n## ပစ်မှတ်ဖောက်သည်\n\n## ဝင်ငွေရရှိပုံ\n\n## စတင်ရန် အရင်းအနှီး\n\n| ကုန်ကျစရိတ် | ခန့်မှန်းငွေ |\n|---|---:|\n| ပစ္စည်း/ကိရိယာ |  |\n| စတင်လည်ပတ်ငွေ |  |\n\n## လစဉ်လည်ပတ်စရိတ်\n\n## ဈေးနှုန်းနှင့် အမြတ်တွက်ချက်မှု\n\n## ပြိုင်ဘက်နှင့် ကွာခြားချက်\n\n## Marketing နှင့် ဖောက်သည်ရှာဖွေမှု\n\n## စတင်လုပ်ဆောင်ရန် အဆင့်များ\n\n1. \n2. \n3. \n\n## အန္တရာယ်နှင့် စိန်ခေါ်မှုများ\n\n## နောက်ဆုံးသုံးသပ်ချက်\n\n` ,
};
type Draft = typeof blank;
const categories = ['အသေးစားလုပ်ငန်း','Online Business','Food & Beverage','Retail & Trading','Service Business','Digital Business','Agriculture','Manufacturing','Startup & Technology','အခြား'];

function slugify(s: string) { return s.toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-').replace(/-+/g, '-'); }

export default function IdeaEditor() {
  const [list, setList] = useState<Idea[]>([]);
  const [f, setF] = useState<Draft>(blank);
  const [preview, setPreview] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'write'|'preview'>('write');
  const editor = useRef<HTMLTextAreaElement>(null);

  async function load() {
    const { data, error } = await supabase.from('ideas').select('*').order('created_at', { ascending: false });
    if (error) setMsg(errorText(error, T.load)); else setList((data ?? []) as Idea[]);
  }
  useEffect(() => { void load(); }, []);
  const change = (key: keyof Draft, value: string) => setF(old => ({ ...old, [key]: value }));
  function insert(text: string) {
    const el = editor.current;
    if (!el) return change('md', f.md + text);
    const start = el.selectionStart, end = el.selectionEnd;
    const next = f.md.slice(0, start) + text + f.md.slice(end);
    change('md', next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + text.length, start + text.length); });
  }
  function newPost() { setF({ ...blank }); setPreview(false); setTab('write'); setMsg(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function edit(i: Idea) {
    setF({ id: i.id, title: i.title, slug: i.slug, category: i.category, summary: i.summary,
      capital_range: i.capital_range, est_profit: i.est_profit, time_needed: i.time_needed,
      level_label: i.level_label, location_note: i.location_note, cover_image_url: i.cover_image_url ?? '',
      tags: (i.tags ?? []).join(', '), status: i.status, md: toMarkdown(i) });
    setPreview(false); setTab('write'); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function row() {
    const { id, md, ...v } = f;
    return { ...v, slug: v.slug || slugify(v.title), cover_image_url: v.cover_image_url || null,
      tags: v.tags.split(',').map(x => x.trim()).filter(Boolean), body_json: { md } };
  }
  async function save(e?: FormEvent, status = f.status) {
    e?.preventDefault();
    if (!f.title.trim() || !f.summary.trim() || !f.md.trim()) return setMsg('ခေါင်းစဉ်၊ အကျဉ်းချုပ်နှင့် ဆောင်းပါးအကြောင်းအရာ ဖြည့်ပါ။');
    setBusy(true); setMsg('');
    const payload = { ...row(), status };
    const result = f.id ? await supabase.from('ideas').update(payload).eq('id', f.id) : await supabase.from('ideas').insert(payload);
    setBusy(false);
    if (result.error) return setMsg(errorText(result.error, T.save));
    setMsg(status === 'published' ? 'ဆောင်းပါးကို ထုတ်ဝေပြီးပါပြီ။' : 'Draft သိမ်းဆည်းပြီးပါပြီ။');
    setF({ ...blank }); setTab('write'); setPreview(false);
    await load();
  }
  const previewIdea = { ...row(), id: f.id || 'preview', created_at: new Date().toISOString(), is_sample: false } as unknown as Idea;

  return <section className="wp-admin">
    <div className="wp-heading"><div><span className="wp-eyebrow">IDEABASE PUBLISHING DESK</span><h1>ဆောင်းပါး စီမံခန့်ခွဲမှု</h1><p>ရေးသားပါ၊ Draft သိမ်းပါ၊ Preview ကြည့်ပြီး ထုတ်ဝေပါ။</p></div><button type="button" className="wp-new" onClick={newPost}>＋ ဆောင်းပါးအသစ်</button></div>
    <div className="wp-workspace">
      <form className="wp-compose" onSubmit={e => save(e)}>
        <div className="wp-compose-top"><span>{f.id ? 'EDIT ARTICLE / ဆောင်းပါးပြင်ဆင်ခြင်း' : 'NEW ARTICLE / ဆောင်းပါးအသစ်'}</span><span className={f.status === 'published' ? 'wp-status live' : 'wp-status'}>{f.status === 'published' ? 'PUBLISHED' : 'DRAFT'}</span></div>
        <input className="wp-title" aria-label="Article title" placeholder="ဒီမှာ ဆောင်းပါးခေါင်းစဉ် ရေးပါ…" value={f.title} onChange={e => { const title = e.target.value; setF(old => ({ ...old, title, slug: old.id || old.slug ? old.slug : slugify(title) })); }} />
        <div className="wp-permalink"><span>Permalink</span><span>/idea/</span><input aria-label="URL slug" value={f.slug} onChange={e => change('slug', slugify(e.target.value))} placeholder="article-url" /></div>
        <label className="wp-label">အကျဉ်းချုပ် <small>စာဖတ်သူကို ဘာအကြောင်းလဲဆိုတာ တိုတိုရှင်းရှင်းပြောပါ</small><textarea className="wp-excerpt" rows={3} value={f.summary} onChange={e => change('summary', e.target.value)} placeholder="ဒီလုပ်ငန်းအကြောင်း အဓိကအချက်များကို ရေးပါ…" /></label>
        <div className="wp-editor-tabs"><button type="button" className={tab === 'write' ? 'active' : ''} onClick={() => setTab('write')}>✎ ရေးသားရန်</button><button type="button" className={tab === 'preview' ? 'active' : ''} onClick={() => { setTab('preview'); setPreview(true); }}>◉ Preview</button><span>Rich text / Markdown</span></div>
        {tab === 'write' ? <>
          <div className="wp-toolbar" aria-label="Formatting tools">
            <button type="button" onClick={() => insert('\n## ခေါင်းစဉ်အသစ်\n\n')}>H2</button><button type="button" onClick={() => insert('\n### ခေါင်းစဉ်ခွဲ\n\n')}>H3</button><button type="button" onClick={() => insert('**အလေးပေးစာသား**')}>B</button><button type="button" onClick={() => insert('\n> အရေးကြီးသော အချက်\n')}>❞</button><button type="button" onClick={() => insert('\n- စာရင်းအချက်\n')}>• List</button><button type="button" onClick={() => insert('\n1. ပထမအဆင့်\n2. ဒုတိယအဆင့်\n')}>1. List</button><button type="button" onClick={() => insert('\n| အချက် | အသေးစိတ် |\n|---|---|\n| | |\n')}>▦ Table</button><button type="button" onClick={() => insert('\n[လင့်ခ်စာသား](https://example.com)\n')}>↗ Link</button></div>
          <textarea ref={editor} className="wp-body-editor" aria-label="Article content" value={f.md} onChange={e => change('md', e.target.value)} spellCheck placeholder="ဆောင်းပါးအပြည့်အစုံကို ဒီမှာရေးပါ…" />
          <p className="wp-help">မြန်မာဘာသာဖြင့် ရေးသားနိုင်သည်။ Toolbar ကိုသုံး၍ ခေါင်းစဉ်၊ စာရင်း၊ ဇယားနှင့် အရေးကြီးအချက်များ ထည့်နိုင်သည်။</p>
        </> : <div className="wp-preview"><Article idea={previewIdea} /></div>}
        <div className="wp-compose-actions"><button type="button" onClick={newPost}>အသစ်စရေးရန်</button><button type="submit" disabled={busy}>{busy ? 'သိမ်းဆည်းနေသည်…' : 'Draft သိမ်းဆည်းရန်'}</button><button type="button" className="wp-publish" disabled={busy} onClick={() => { void save(undefined, 'published'); }}>ထုတ်ဝေရန် ↗</button></div>
        {msg && <p role="status" className="toast">{msg}</p>}
      </form>
      <aside className="wp-sidebar">
        <section className="wp-box"><div className="wp-box-head">ထုတ်ဝေမှု <span>▾</span></div><div className="wp-box-body"><p>အခြေအနေ <strong>{f.status === 'published' ? 'ထုတ်ဝေပြီး' : 'Draft'}</strong></p><p>ဝင်ရောက်ခွင့် <strong>Paid members only</strong></p><button type="button" className="wp-side-preview" onClick={() => { setTab('preview'); setPreview(true); }}>Preview ကြည့်ရန်</button></div><div className="wp-box-foot"><span>အဆင်သင့်ဖြစ်ပါက ထုတ်ဝေပါ</span></div></section>
        <section className="wp-box"><div className="wp-box-head">ဆောင်းပါးအချက်အလက်</div><div className="wp-box-body">
          <label className="wp-label">အမျိုးအစား<select value={f.category} onChange={e => change('category', e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="wp-label">Cover image URL<input type="url" value={f.cover_image_url} onChange={e => change('cover_image_url', e.target.value)} placeholder="https://…" /></label>
          <label className="wp-label">စတင်အရင်းအနှီး<input value={f.capital_range} onChange={e => change('capital_range', e.target.value)} placeholder="ဥပမာ - ၅ သိန်း မှ ၁၀ သိန်း" /></label>
          <label className="wp-label">ခန့်မှန်းအမြတ်<input value={f.est_profit} onChange={e => change('est_profit', e.target.value)} placeholder="ဥပမာ - တစ်လ ၂ သိန်းမှ ၄ သိန်း" /></label>
          <label className="wp-label">စတင်ရန်ကြာချိန်<input value={f.time_needed} onChange={e => change('time_needed', e.target.value)} placeholder="ဥပမာ - ၂ ပတ်" /></label>
          <label className="wp-label">လုပ်ငန်းအဆင့်<select value={f.level_label} onChange={e => change('level_label', e.target.value)}><option>လွယ်ကူ</option><option>အလယ်အလတ်</option><option>ခက်ခဲ</option></select></label>
          <label className="wp-label">ဈေးကွက် / နေရာ<input value={f.location_note} onChange={e => change('location_note', e.target.value)} placeholder="မြန်မာနိုင်ငံ / ရန်ကုန်" /></label>
          <label className="wp-label">Tags<input value={f.tags} onChange={e => change('tags', e.target.value)} placeholder="online, retail, food" /></label>
        </div></section>
        <section className="wp-box"><div className="wp-box-head">ရေးသားရန် လမ်းညွှန်</div><div className="wp-box-body wp-guide"><p>✓ ဖောက်သည်ပြဿနာကို ရှင်းပြပါ</p><p>✓ ကုန်ကျစရိတ်ကို အသေးစိတ်ဖော်ပြပါ</p><p>✓ အမြတ်ခန့်မှန်းချက်၏ ယူဆချက်ကို ထည့်ပါ</p><p>✓ လက်တွေ့စတင်နိုင်မည့် အဆင့်များရေးပါ</p><small>အချက်အလက်နှင့် ခန့်မှန်းချက်ကို ခွဲခြားဖော်ပြပါ။ အမြတ်အာမခံချက် မပေးပါနှင့်။</small></div></section>
      </aside>
    </div>
    <section className="wp-post-list"><div className="wp-list-heading"><h2>ဆောင်းပါးများ ({list.length})</h2><span>Draft နှင့် ထုတ်ဝေပြီးသော ဆောင်းပါးများ</span></div>{list.length === 0 ? <p>ဆောင်းပါးမရှိသေးပါ။ အပေါ်တွင် စတင်ရေးသားနိုင်ပါသည်။</p> : list.map(i => <div className="wp-post-item" key={i.id}><div><strong>{i.title}</strong><small>{i.category} · {i.status === 'published' ? 'ထုတ်ဝေပြီး' : 'Draft'}</small></div><button type="button" onClick={() => edit(i)}>ပြင်ဆင်ရန်</button></div>)}</section>
  </section>;
}
