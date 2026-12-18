import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Minus, Plus, Loader2, Check } from 'lucide-react';
import DailyFrame from '@/components/DailyFrame';
import DailyLegalFooter from '@/components/DailyLegalFooter';
import HomeControl from '@/components/HomeControl';
import FelixSignature from '@/components/FelixSignature';
import SupportBlock from '@/components/SupportBlock';
import PreorderCardsPhoto from '@/components/PreorderCardsPhoto';
import headshotAsset from '@/assets/felix-headshot.jpg.asset.json';
import { Button } from '@/components/ui/button';
import { rulesType, GAME_COLORS, ChapterDivider, READ_W } from '@/components/rulesLayout';
import { useIsMobile } from '@/hooks/use-mobile';
import { BORDER, COLORS, RAW, SPACE, RADIUS, textStyle } from '@/lib/tokens';
import { supabase } from '@/integrations/supabase/client';
import { trackEvent } from '@/lib/analytics';
import { gamesLabel, proofLabel } from '@/lib/preorder';
import { subscribeToUpdates } from '@/lib/updatesSubscribe';
import { hasUpdatesSubscription } from '@/lib/updatesSubscriptionStatus';
import { isValidEmail } from '@/lib/dailySubscribe';
import { playSubscribed } from '@/lib/sounds';
import { hapticError, hapticSuccess } from '@/lib/haptics';
import { tr } from "@/lib/i18n";
import { tieLastWords } from '@/lib/typography';

/** Glue the last two words so copy never ends on a lone word, even where text-wrap: pretty is missing. */
const tie = (copy: string) => tieLastWords(copy, 2);

// The IRL cart is closed (18 Dec 2026, Felix): the first run is sold through and
// the last decks go to giveaways. Every buy spot is now a signup to the general
// updates list, so people hear first when there is a new drop.
const FAQ = [
 ['Can I still buy it?', "Not right now. Our first run is closed. Sign up above and we'll email you when there is a new drop."],
 ['When is the next drop?', "We don't have a date yet. People on the list hear about it first."],
 ['What will you email me?', "General Whoop! Whoop! updates: new drops of the card game, plus the odd game news. Unsubscribe any time."],
 ['Is it the same game as the one online?', 'Yes. Solo and Together use the same rules. The table version adds a bigger 4 by 3 grid for harder games.'],
 ['Is it good for kids?', 'Yes! We recommend playing with ages 7 and up, though it is dependent on the maturity and memory of your kiddo. They are oftentimes better players than adults.'],
];
export default function PreorderPage() {
 const mobile = useIsMobile();
 const { body, read } = rulesType(mobile);
 const [email, setEmail] = React.useState('');
 const [busy, setBusy] = React.useState(false);
 const [error, setError] = React.useState<null | 'invalid' | 'failed'>(null);
 const [joined, setJoined] = React.useState(() => hasUpdatesSubscription());
 const [proof, setProof] = React.useState({ players: 0, games: 0, dailies: 0 });
 const pending = React.useRef(false);
 React.useEffect(() => {
  trackEvent('preorder_view');
  let active = true;
  void supabase.rpc('public_preorder_proof').then(({ data }) => { const row = Array.isArray(data) ? data[0] : undefined; if (active && row) setProof({ players: Number(row.players), games: Number(row.games), dailies: Number(row.dailies) }); });
  return () => { active = false; };
 }, []);
 async function signUp(e: React.FormEvent) {
  e.preventDefault();
  if (pending.current) return;
  if (!isValidEmail(email.trim().toLowerCase())) { setError('invalid'); hapticError(); return; }
  pending.current = true; setBusy(true); setError(null);
  const ok = await subscribeToUpdates(email, 'preorder');
  pending.current = false; setBusy(false);
  if (ok) { setJoined(true); hapticSuccess(); playSubscribed(); } else { setError('failed'); hapticError(); }
 }
 const heading: React.CSSProperties = { ...textStyle('resultHero', mobile), color: COLORS.ink, margin: 0, lineHeight: 1.05, textAlign: 'center', letterSpacing: 0 };
 const link: React.CSSProperties = { ...body, color: COLORS.blueText, textDecoration: 'underline', textUnderlineOffset: 5, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' };
 const section: React.CSSProperties = { ...read, maxWidth: 720, textAlign: 'center', gap: mobile ? SPACE[12] : SPACE[16] };
 const divider = () => <ChapterDivider mobile={mobile} />;
 const brand = <span style={{ whiteSpace: 'nowrap' }}><span>Wh</span><span style={{ color: COLORS.orange }}>oo</span><span style={{ color: COLORS.blue }}>p</span><span style={{ color: COLORS.red }}>!</span>{" "}<span>Wh</span><span style={{ color: COLORS.orange }}>oo</span><span style={{ color: COLORS.blue }}>p</span><span style={{ color: COLORS.red }}>!</span></span>;
 const panel: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: SPACE[12], padding: mobile ? SPACE[12] : SPACE[16], borderRadius: RADIUS.md, background: RAW.warmBlack, color: RAW.cream, width: '100%', maxWidth: 540, margin: '0 auto', boxSizing: 'border-box' };
 const purchaseGroup: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: SPACE[6], width: '100%', maxWidth: 540, margin: '0 auto' };
 const field: React.CSSProperties = { ...textStyle('chip', mobile), minHeight: 56, width: '100%', boxSizing: 'border-box', padding: `0 ${SPACE[6]}px`, borderRadius: RADIUS.sm, border: `1.5px solid ${RAW.cream}`, background: 'transparent', color: 'inherit', textAlign: 'center' };
 const controls = (id: string) => joined
  ? <p role="status" style={{ ...body, color: 'inherit', margin: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: SPACE[3] }}><Check size={28} aria-hidden="true" /><span style={{ whiteSpace: 'pre-line' }}>{tie(tr("You're on the list."))}{'\n'}{tie(tr("We'll tell you first when there is a new drop."))}</span></p>
  : <form onSubmit={e => void signUp(e)} noValidate style={{ display: 'grid', gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto', gap: SPACE[6], alignItems: 'center', width: '100%' }}>
   <label htmlFor={id} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{tr("Email")}</label>
   <input id={id} className="ww-irl-email" type="email" inputMode="email" autoComplete="email" placeholder={tr("Your email")} value={email} disabled={busy} onChange={e => { setEmail(e.target.value); if (error) setError(null); }} aria-invalid={error === 'invalid'} style={field} />
   <Button type="submit" disabled={busy} style={{ ...textStyle('chip', mobile), background: COLORS.red, color: COLORS.onRed, width: '100%', minHeight: 56, whiteSpace: 'normal', padding: `0 ${SPACE[8]}px` }}>{busy ? <Loader2 className="animate-spin" aria-label={tr("Loading")} /> : null}{tr("Keep Me Posted")}</Button>
   {error && <p role="alert" style={{ ...body, color: 'inherit', margin: 0, gridColumn: '1 / -1' }}>{error === 'invalid' ? tr("That email doesn't look right.") : tr("Something went wrong. Try again.")}</p>}
  </form>;
 const buy = () => <div style={panel}><div style={{ display: 'flex', flexDirection: 'column', gap: SPACE[3], alignItems: 'center' }}><p style={{ ...textStyle('label', mobile), color: 'inherit', margin: 0 }}>{tr("First run closed")}</p><p style={{ ...textStyle('resultHero', mobile), lineHeight: 1, margin: 0, color: 'inherit' }}>{tr("Get first dibs.")}</p></div><p style={{ ...body, color: 'inherit', maxWidth: 380, whiteSpace: 'pre-line' }}>{tie(tr("Sign up to stay in the know."))}{'\n'}{tie(tr("We'll email you when there is a new drop."))}</p>{controls('irl-email-top')}</div>;
 const label = proofLabel(proof.players);
 const stats = ([
  [label, tr('players')],
  [gamesLabel(proof.games), tr('games played')],
 ] as [string | null, string][]).filter((s): s is [string, string] => s[0] !== null);
 return <><Helmet><title>{tr("Whoop! Whoop! | The Card Game")}</title><meta name="description" content="The memory game where the rules keep changing, as a real card game. The first run is closed. Sign up to hear first when there is a new drop." /><link rel="canonical" href="https://whoop-whoop.com/preorder" /><meta property="og:url" content="https://whoop-whoop.com/preorder" /></Helmet><HomeControl /><DailyFrame wide scroll align="top" topControl railGap={SPACE[20]}><article className="ww-page-in" style={{ width: '100%', maxWidth: 804, paddingTop: SPACE[6], paddingBottom: SPACE[12], display: 'flex', flexDirection: 'column' }}>
  <header style={{ ...section, alignSelf: 'center' }}><p style={{ ...textStyle('label', mobile), color: COLORS.inkMuted, margin: 0 }}>{tr("The Card Game · Next Drop Coming")}</p><h1 style={{ ...heading, fontSize: Math.round(rulesType(mobile).hero * 1.2) }}>{tr("Bring")} {brand}<br />{tr("to the table.")}</h1><p style={body}>{tie(tr("The memory game where the rules keep changing. With real cards, a real die, and a bag that fits in your pocket."))}</p>
  <PreorderCardsPhoto priority maxWidth={560} style={{ margin: `${SPACE[6]}px auto` }} /><div style={purchaseGroup}>{buy()}<SupportBlock mobile={mobile} body={body} /></div></header>
  {divider()}<section style={section}><h2 style={heading}>{tr("Nine cards. One die.")}<br /><span style={{ fontStyle: 'italic' }}>{tr("Everyone shouting.")}</span></h2><div style={{ display: 'grid', gridTemplateColumns: mobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: SPACE[10] }}>{[[tr('Roll'), tie(tr('Roll the die to reveal the rule for the round. Match the shape, color, or number.'))], [tr('Flip'), tie(tr('Reveal two cards per turn. Then flip them back over to hide them again.'))], ['Whoop! Whoop!', tie(tr('Yell out Whoop! Whoop! when you think you have a matching pair.'))]].map(([title, copy], i) => <div key={title} style={{ display: 'flex', flexDirection: 'column', gap: SPACE[4] }}><span style={{ ...textStyle('resultHero', mobile), color: GAME_COLORS[i] }}>{i + 1}</span><h3 style={{ ...textStyle('title', mobile), color: COLORS.ink, margin: 0 }}>{title}</h3><p style={body}>{copy}</p></div>)}</div><Link to="/rules" style={link}>{tr("Read the full rules")}</Link></section>
  {divider()}<section style={section}><h2 style={heading}>{tr("What's in the bag")}</h2><ul style={{ ...body, listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: SPACE[4] }}><li><strong>{tr("48 cards.")}</strong> {tr("Each one different.")}</li><li><strong>{tr("1 Match Die.")}</strong> {tr("Shape, number, or color.")}</li><li><strong>{tr("4 QR cards.")}</strong> {tr("They bring you to the game rules.")}</li><li><strong>{tr("1 canvas drawstring bag.")}</strong> {tr("To keep your new favorite game safe.")}</li></ul><p style={{ ...textStyle('caption', mobile), color: COLORS.inkMuted, margin: 0 }}>{tie(tr("2 to 6 players · Ages 7+ (our recommendation, but your house, your rules)"))}</p></section>
  {label && <>{divider()}<section style={{ ...section, gap: SPACE[8] }}><p style={{ ...body, margin: 0 }}>{tr("People already love Whoop! Whoop!")}</p><div style={{ display: 'grid', gridTemplateColumns: mobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: mobile ? SPACE[6] : SPACE[8], width: '100%', maxWidth: 720 }}>{stats.map(([value, caption]) => <div key={caption} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: SPACE[3], padding: mobile ? `${SPACE[6]}px ${SPACE[4]}px` : `${SPACE[10]}px ${SPACE[6]}px`, background: COLORS.panel, border: BORDER.heavy, borderRadius: RADIUS.md, boxSizing: 'border-box' }}><span style={{ ...heading, fontSize: mobile ? 46 : 76, color: COLORS.ink, lineHeight: 1 }}>{value}</span><span style={{ ...textStyle('label', mobile), color: COLORS.inkMuted, margin: 0 }}>{caption}</span></div>)}</div><Link style={link} to="/daily">{tr("Play today's Daily")}</Link></section></>}
  {divider()}<section style={{ ...section, background: RAW.cream, color: RAW.warmBlack, borderRadius: RADIUS.md, padding: mobile ? SPACE[8] : SPACE[12], boxSizing: 'border-box' }}><img src={headshotAsset.url} alt={tr("Felix Oliha, designer of Whoop! Whoop!")} width={116} height={116} style={{ width: mobile ? 92 : 116, height: mobile ? 92 : 116, borderRadius: '50%', objectFit: 'cover', display: 'block', margin: '0 auto', border: `2px solid ${RAW.warmBlack}` }} /><p style={{ ...textStyle('title', mobile), fontStyle: 'italic', color: 'inherit', margin: 0 }}>{tr("Hi, I'm Felix and I\u00a0made Whoop! Whoop!")}{'\n'}{tr("for the dinner table.")}</p><p style={{ ...body, color: 'inherit' }}>{tie(tr("The digital game came first because I couldn't wait to get Whoop! Whoop! into your hands. But the idea was always real cards, a real die, and a wild table full of people shouting over each other. This is it! Thank you for your support."))}</p><FelixSignature style={{ height: mobile ? 76 : 104, color: RAW.warmBlack, alignSelf: 'center' }} /><p style={{ ...textStyle('caption', mobile), color: 'inherit', margin: 0 }}>{tr("Designer & game builder, Oleeha & Co")}</p></section>
  {divider()}<section style={{ ...section, maxWidth: READ_W }}><h2 style={heading}>{tr("Questions")}</h2><div style={{ textAlign: 'left' }}>{FAQ.map(([question, answer]) => <details key={question} style={{ borderBottom: `1px solid ${COLORS.inkMuted}`, padding: `${SPACE[5]}px 0` }}><summary style={{ ...textStyle('title', mobile), color: COLORS.ink, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', gap: SPACE[4], alignItems: 'center' }}>{tr(question)}<span className="preorder-plus" aria-hidden="true"><Plus size={20} /></span><span className="preorder-minus" aria-hidden="true"><Minus size={20} /></span></summary><p style={{ ...body, paddingTop: SPACE[4] }}>{tie(tr(answer))}</p></details>)}</div></section>
  {divider()}<section style={{ ...section, gap: SPACE[6] }}><div style={panel}><h2 style={{ ...heading, fontSize: mobile ? 40 : 56, fontStyle: 'italic', color: 'inherit' }}>{tr("Don't miss the next drop")}</h2>{controls('irl-email-bottom')}<p style={{ ...textStyle('caption', mobile), color: 'inherit', margin: 0 }}>{tr("Questions?")} <a href="mailto:hello@whoop-whoop.com" style={{ color: 'inherit', textDecoration: 'underline' }}>hello@whoop-whoop.com</a></p></div><SupportBlock mobile={mobile} body={body} /></section><div style={{ marginTop: mobile ? SPACE[16] : SPACE[20] }}><DailyLegalFooter /></div>
 </article></DailyFrame><style>{`#root .preorder-minus{display:none}#root details[open] .preorder-minus{display:block}#root details[open] .preorder-plus{display:none}`}</style></>;
}
