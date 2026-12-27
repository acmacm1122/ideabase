import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '../lib/supabase';
import { T, errorText } from '../lib/errors';
import { Cover, Story, PREVIEW } from './Feed';
import { Retry } from '../components/ProtectedRoute';
import type { Idea, IdeaPreview } from '../types/database';

export function toMarkdown(i: Idea) {
  const b = i.body_json ?? {};
  if (b.md !== undefined) return b.md;
  return [`## The opportunity\n\n${b.snapshot ?? i.summary}`, b.costs?.length ? `## Startup capital and operating costs\n\n| Cost item | Estimated amount |\n|---|---|\n${b.costs.map(c => `| ${c.item} | ${c.amount} |`).join('\n')}` : '', b.steps?.length ? `## How to launch\n\n${b.steps.map((s, n) => `${n + 1}. ${s}`).join('\n')}` : '', b.pitfalls?.length ? `## Risks and constraints\n\n${b.pitfalls.map(s => `- ${s}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
}
function readMinutes(md: string) { return Math.max(4, Math.ceil(md.trim().split(/\s+/).length / 220)); }
function makeId(text: string) { return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-'); }
export function Article({ idea }: { idea: Idea }) {
  const md = toMarkdown(idea);
  const headings = useMemo(() => md.split('\n').filter(line => /^##\s+/.test(line)).map(line => line.replace(/^##\s+/, '').trim()), [md]);
  const date = new Date(idea.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return <article className="longform-article">
    <div className="article-backline"><Link to="/feed">← Journal</Link><span>IDEABASE / BUSINESS RESEARCH</span></div>
    <header className="article-heading"><p className="article-category">{idea.category} <span>·</span> {readMinutes(md)} MIN READ</p><h1>{idea.title}</h1><p className="article-deck">{idea.summary}</p>
      <div className="article-byline"><span className="article-avatar">A</span><span className="byline-name"><strong>AMEMEHTUN</strong><small>FOUNDER & EDITOR, IDEABASE</small></span><span className="byline-date">{date}</span></div>
    </header>
    <Cover key={idea.cover_image_url} src={idea.cover_image_url} />
    <section className="article-quickfacts" aria-label="Business overview"><div><span>STARTUP CAPITAL</span><strong>{idea.capital_range || 'Not specified'}</strong></div><div><span>ESTIMATED PROFIT</span><strong>{idea.est_profit || 'To be validated'}</strong></div><div><span>TIME TO LAUNCH</span><strong>{idea.time_needed || 'Not specified'}</strong></div><div><span>COMPLEXITY</span><strong>{idea.level_label || 'Not specified'}</strong></div><div><span>MARKET / LOCATION</span><strong>{idea.location_note || 'Market dependent'}</strong></div></section>
    <p className="article-disclaimer">Figures and timelines are working estimates, not guarantees. Validate local demand, costs, regulations and customer willingness to pay before committing capital.</p>
    {headings.length > 1 && <nav className="article-contents" aria-label="Article contents"><div><span>IN THIS ARTICLE</span><strong>Contents</strong></div><ol>{headings.map((heading, index) => <li key={`${heading}-${index}`}><a href={`#${makeId(heading)}`}>{heading}</a></li>)}</ol></nav>}
    <div className="article-layout"><div className="article-body prose"><Markdown remarkPlugins={[remarkGfm]} components={{
      h2: ({ children, ...props }) => { const label = String(children ?? ''); return <h2 id={makeId(label)} {...props}>{children}</h2>; },
      h3: ({ children, ...props }) => <h3 {...props}>{children}</h3>, blockquote: ({ children, ...props }) => <blockquote {...props}>{children}</blockquote>,
      table: ({ children, ...props }) => <div className="article-table-wrap"><table {...props}>{children}</table></div>,
      a: ({ children, ...props }) => <a {...props} target="_blank" rel="noreferrer">{children}</a>,
    }}>{md}</Markdown></div>
    <aside className="article-aside"><div className="aside-card"><span>THE IDEABASE LENS</span><p>Look for evidence of a real customer problem before treating an idea as an opportunity.</p></div><div className="aside-card"><span>KEY ASSUMPTIONS</span><p>Use the numbers in this report as hypotheses to test—not as forecasts or promises.</p></div><div className="aside-signature">AMEMEHTUN<br/><small>FOUNDER, IDEABASE</small></div></aside></div>
    {idea.tags?.length > 0 && <div className="article-tags"><span>FILED UNDER</span>{idea.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
  </article>;
}
export default function IdeaDetail() {
  const { slug } = useParams(); const [idea, setIdea] = useState<Idea | null>(); const [related, setRelated] = useState<IdeaPreview[]>([]); const [error, setError] = useState('');
  async function load() { setError(''); setIdea(undefined); setRelated([]); window.scrollTo(0, 0); const { data, error } = await supabase.from('ideas').select('*').eq('slug', slug).eq('status', 'published').maybeSingle(); if (error) return setError(errorText(error, T.load)); setIdea(data); if (!data) return; const more = await supabase.from('ideas').select(PREVIEW).eq('category', data.category).eq('status', 'published').neq('id', data.id).order('created_at', { ascending: false }).limit(2); setRelated((more.data ?? []) as IdeaPreview[]); }
  useEffect(() => { void load(); }, [slug]);
  return <main className="article-page">{error ? <Retry text={error} onRetry={load} /> : idea === undefined ? <p className="journal-loading" role="status">{T.loading}</p> : idea === null ? <div className="journal-empty"><h2>Article not found.</h2><Link to="/feed">Return to the journal</Link></div> : <Article idea={idea} />}
    {related.length > 0 && <section className="related-research"><div className="journal-section-line"><span>CONTINUE READING</span><span>RELATED RESEARCH</span></div><div className="related-grid">{related.map(item => <Story key={item.id} idea={item} />)}</div></section>}
  </main>;
}
