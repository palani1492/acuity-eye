/**
 * "Did you go?" follow-up. A referral only helps if the person goes. In the Peek Vision trial in Kenya, an SMS
 * follow-up to referred people raised attendance at the eye clinic from 22% to 54% (Rono et al., Lancet Glob Health 2018).
 * We cannot send SMS from a phone-only app, so the app asks the family itself when it is reopened a day or more later.
 */
import { h } from './ui';
import { getPeople, savePerson, type FollowUp, type Person } from './store';
import { refer, type Session } from './screener';

export const DAY_MS = 86_400_000;

/** Amber or red: a result that sends the person to an eye doctor. Any other state (green, a milder new one) does not. */
export const isReferred = (light: string) => light === 'amber' || light === 'red';

/** Reopened a day or more after the check (or after the last "not yet"/"booked" answer) and not yet "went". */
export function followUpDue(p: Person, light: string, now: Date = new Date()): boolean {
  if (!isReferred(light) || p.followUp?.status === 'went') return false;
  const since = Date.parse(p.followUp?.at ?? p.at);
  return Number.isFinite(since) && now.getTime() - since >= DAY_MS;
}

export function setFollowUp(id: string, fu: FollowUp): void {
  const p = getPeople().find((x) => x.id === id);
  if (p) savePerson({ ...p, followUp: fu });
}

/** Class summary counts: of those referred, how many went, booked, and have not yet. */
export function followCounts(s: Session) {
  const referred = s.people.filter(refer);
  const went = referred.filter((p) => p.followUp === 'went').length;
  const booked = referred.filter((p) => p.followUp === 'booked').length;
  return { referred: referred.length, went, booked, notYet: referred.length - went - booked };
}

type Tx = (key: string, vars?: Record<string, string | number>) => string;

export interface FollowUpOpts {
  tx: Tx;
  now?: () => Date;
  onSave: (fu: FollowUp) => void;
  /** Offered after "Not yet": the existing calendar reminder and the referral slip. */
  onRemind?: () => void;
  onSlip?: () => void;
}

/** The small card. Re-renders itself in place as the family answers. */
export function followUpCard(p: Person, o: FollowUpOpts): HTMLElement {
  const { tx } = o;
  const box = h('section', { class: 'followup', 'data-testid': 'followup' });
  let fu = p.followUp;
  const save = (next: FollowUp) => {
    fu = next;
    o.onSave(next);
    draw();
  };
  const stamp = () => (o.now ?? (() => new Date()))().toISOString();
  const btn = (testid: string, key: string, run: () => void, cls = 'secondary') => h('button', { class: cls, type: 'button', 'data-testid': testid, onclick: run }, tx(key));
  const draw = () => {
    if (!fu) {
      box.replaceChildren(
        h('h2', {}, tx('fu.q', { name: p.name })),
        h('div', { class: 'fu-row' }, btn('fu-went', 'fu.went', () => save({ status: 'went', at: stamp() })), btn('fu-booked', 'fu.booked', () => save({ status: 'booked', at: stamp() })), btn('fu-notyet', 'fu.notYet', () => save({ status: 'not-yet', at: stamp() }))),
      );
      return;
    }
    const cur = fu;
    const kids: Node[] = [h('p', { class: 'fu-status', 'data-testid': 'fu-status', 'data-status': cur.status }, tx(cur.status === 'went' ? 'fu.doneWent' : cur.status === 'booked' ? 'fu.doneBooked' : 'fu.doneNotYet', { name: p.name }))];
    if (cur.status === 'went' && cur.glasses === undefined) {
      kids.push(
        h('p', {}, tx('fu.glasses')),
        h('div', { class: 'fu-row' }, btn('fu-glasses-yes', 'fu.yes', () => save({ ...cur, glasses: true })), btn('fu-glasses-no', 'fu.no', () => save({ ...cur, glasses: false }))),
      );
    }
    if (cur.status === 'went' && cur.glasses !== undefined) kids.push(h('p', { class: 'hint' }, tx(cur.glasses ? 'fu.glassesYes' : 'fu.glassesNo')));
    if (cur.status === 'not-yet') {
      kids.push(h('div', { class: 'fu-row' }, ...[o.onRemind && btn('fu-remind', 'share.remind', o.onRemind), o.onSlip && btn('fu-slip', 'slip.button', o.onSlip)].filter((x): x is HTMLButtonElement => !!x)));
    }
    kids.push(btn('fu-change', 'fu.change', () => ((fu = undefined), draw()), 'link'));
    box.replaceChildren(h('h2', {}, tx('fu.title')), ...kids);
  };
  draw();
  return box;
}
