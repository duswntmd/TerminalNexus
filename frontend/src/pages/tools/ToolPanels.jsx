import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildNginx, formatDuration, nextRuns, octalToPerms, parseCidr, parseCron, permsToOctal,
  permsToSymbolic, raidCapacity, splitSubnet, subnetInfo, symbolicToPerms, transferSeconds,
} from './toolsLogic';
import { searchPorts } from './portsData';
import { MAX_LINES, analyzeLog, formatBytes } from './logLogic';
import { dockerRunToCompose } from './composeLogic';
import { buildSystemd, systemdCommands, checkUnit, UNIT_SAMPLE, UNIT_VERIFY } from './systemdLogic';
import { STATUS_CLASSES, searchStatus } from './httpStatusData';

export const Copy = ({ text }) => {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      setDone(false);
    }
  };
  return <button type="button" className="tl-copy" onClick={copy}>{done ? t('tools.copied') : t('tools.copy')}</button>;
};

export const Result = ({ rows }) => (
  <dl className="tl-result">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const fixed = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

/* ── 서브넷 ── */
export const SubnetTool = () => {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('192.168.0.10/24');
  const [split, setSplit] = useState(0);
  const parsed = parseCidr(text);
  const info = parsed && subnetInfo(parsed);
  const sub = parsed && split ? splitSubnet(parsed, split) : null;
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'ko-KR';

  return (
    <>
      <label className="tl-field">
        <span>{t('tools.subnet.input')}</span>
        <input value={text} onChange={(e) => { setText(e.target.value); setSplit(0); }} spellCheck="false" placeholder="10.0.0.1/8" />
      </label>
      {!parsed && <p className="tl-error" role="alert">{t('tools.subnet.invalid')}</p>}
      {info && (
        <>
          <Result rows={[
            [t('tools.subnet.cidr'), info.cidr],
            [t('tools.subnet.mask'), info.mask],
            [t('tools.subnet.wildcard'), info.wildcard],
            [t('tools.subnet.broadcast'), info.broadcast],
            [t('tools.subnet.range'), `${info.first} ~ ${info.last}`],
            [t('tools.subnet.hosts'), info.hosts.toLocaleString(locale)],
            [t('tools.subnet.kind'), t(`tools.subnet.kinds.${info.kind}`)],
          ]} />
          {info.prefix < 32 && (
            <label className="tl-field">
              <span>{t('tools.subnet.split')}</span>
              <select value={split} onChange={(e) => setSplit(Number(e.target.value))}>
                <option value={0}>{t('tools.subnet.no_split')}</option>
                {Array.from({ length: Math.min(32 - info.prefix, 12) }, (_, i) => info.prefix + i + 1).map((p) => (
                  <option key={p} value={p}>/{p}</option>
                ))}
              </select>
            </label>
          )}
          {sub && (
            <>
              <p className="tl-note">{t('tools.subnet.split_count', { count: sub.total, total: sub.total.toLocaleString(locale) })}</p>
              <div className="tl-table-wrap">
                <table className="tl-table">
                  <thead><tr><th>{t('tools.subnet.cidr')}</th><th>{t('tools.subnet.range')}</th><th>{t('tools.subnet.broadcast')}</th></tr></thead>
                  <tbody>
                    {sub.items.map((s) => <tr key={s.cidr}><td>{s.cidr}</td><td>{s.first} ~ {s.last}</td><td>{s.broadcast}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
};

/* ── RAID ── */
export const RaidTool = () => {
  const { t } = useTranslation();
  const [level, setLevel] = useState(5);
  const [disks, setDisks] = useState(4);
  const [size, setSize] = useState(4);
  const [groups, setGroups] = useState(2);
  const r = raidCapacity({ level, disks: Math.floor(num(disks)), size: num(size), groups: Math.floor(num(groups)) });

  return (
    <>
      <div className="tl-grid">
        <label className="tl-field">
          <span>{t('tools.raid.level')}</span>
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            {[0, 1, 5, 6, 10, 50, 60].map((l) => <option key={l} value={l}>RAID {l}</option>)}
          </select>
        </label>
        <label className="tl-field">
          <span>{t('tools.raid.disks')}</span>
          <input type="number" min="1" max="256" value={disks} onChange={(e) => setDisks(e.target.value)} />
        </label>
        <label className="tl-field">
          <span>{t('tools.raid.size')}</span>
          <input type="number" min="0.1" step="0.1" value={size} onChange={(e) => setSize(e.target.value)} />
        </label>
        {(level === 50 || level === 60) && (
          <label className="tl-field">
            <span>{t('tools.raid.groups')}</span>
            <input type="number" min="2" value={groups} onChange={(e) => setGroups(e.target.value)} />
          </label>
        )}
      </div>
      {r.error ? (
        <p className="tl-error" role="alert">{t(`tools.raid.err_${r.error}`, { min: r.min, per: r.perGroup })}</p>
      ) : (
        <>
          <div className="tl-bar" role="img" aria-label={`${r.efficiency.toFixed(1)}%`}>
            <span style={{ width: `${r.efficiency}%` }} />
          </div>
          <Result rows={[
            [t('tools.raid.usable'), `${fixed(r.usable)} TB (${r.usableTiB.toFixed(2)} TiB)`],
            [t('tools.raid.raw'), `${fixed(r.raw)} TB`],
            [t('tools.raid.redundancy'), `${fixed(r.parity)} TB`],
            [t('tools.raid.efficiency'), `${r.efficiency.toFixed(1)}%`],
            [t('tools.raid.tolerance'), r.tolerance.min === r.tolerance.max
              ? t('tools.raid.tol_one', { n: r.tolerance.min })
              : t('tools.raid.tol_range', { min: r.tolerance.min, max: r.tolerance.max })],
            [t('tools.raid.penalty'), t('tools.raid.penalty_val', { n: r.writePenalty })],
          ]} />
          {level === 5 && num(size) >= 8 && <p className="tl-warn">{t('tools.raid.warn_r5')}</p>}
          {level === 0 && <p className="tl-warn">{t('tools.raid.warn_r0')}</p>}
        </>
      )}
    </>
  );
};

/* ── cron ── */
const PRESETS = [['*/5 * * * *', 'every5'], ['0 * * * *', 'hourly'], ['0 3 * * *', 'daily3'], ['0 9 * * 1-5', 'weekday9'], ['0 0 1 * *', 'monthly']];

export const CronTool = () => {
  const { t, i18n } = useTranslation();
  const [expr, setExpr] = useState('0 9 * * 1-5');
  const cron = useMemo(() => parseCron(expr), [expr]);
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'ko-KR';
  const fmt = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const runs = cron.error ? [] : nextRuns(cron);

  return (
    <>
      <label className="tl-field">
        <span>{t('tools.cron.input')}</span>
        <input className="tl-mono" value={expr} onChange={(e) => setExpr(e.target.value)} spellCheck="false" />
      </label>
      <div className="tl-cron-legend" aria-hidden="true">
        {['minute', 'hour', 'dom', 'month', 'dow'].map((f) => <span key={f}>{t(`tools.cron.f_${f}`)}</span>)}
      </div>
      <div className="tl-chips">
        {PRESETS.map(([v, k]) => <button key={k} type="button" onClick={() => setExpr(v)}>{t(`tools.cron.p_${k}`)}</button>)}
      </div>
      {cron.error ? (
        <p className="tl-error" role="alert">
          {cron.error === 'fields' ? t('tools.cron.err_fields') : t('tools.cron.err_field', { f: t(`tools.cron.f_${cron.error}`) })}
        </p>
      ) : (
        <>
          <h3 className="tl-sub">{t('tools.cron.next')}</h3>
          {runs.length
            ? <ol className="tl-runs">{runs.map((d) => <li key={d.getTime()}>{fmt.format(d)}</li>)}</ol>
            : <p className="tl-note">{t('tools.cron.never')}</p>}
          <p className="tl-note">{t('tools.cron.tz')}</p>
          <div className="tl-code-row">
            <code>{`${expr.trim()} /path/to/script.sh`}</code>
            <Copy text={`${expr.trim()} /path/to/script.sh`} />
          </div>
        </>
      )}
    </>
  );
};

/* ── chmod ── */
export const ChmodTool = () => {
  const { t } = useTranslation();
  const [perms, setPerms] = useState(() => octalToPerms('755'));
  const [text, setText] = useState('755');
  const [recursive, setRecursive] = useState(false);
  const [bad, setBad] = useState(false);

  const octal = permsToOctal(perms);
  const symbolic = permsToSymbolic(perms);
  const command = `chmod ${recursive ? '-R ' : ''}${octal} ${t('tools.chmod.target')}`;

  const apply = (p) => { setPerms(p); setText(permsToOctal(p)); setBad(false); };
  const onText = (v) => {
    setText(v);
    const p = octalToPerms(v.trim()) || symbolicToPerms(v);
    setBad(!p);
    if (p) setPerms(p);
  };
  const flip = (who, bit) => apply({ ...perms, [who]: { ...perms[who], [bit]: !perms[who][bit] } });
  const flipSpecial = (bit) => apply({ ...perms, special: perms.special ^ bit });

  return (
    <>
      <label className="tl-field">
        <span>{t('tools.chmod.input')}</span>
        <input className="tl-mono" value={text} onChange={(e) => onText(e.target.value)} spellCheck="false" />
      </label>
      {bad && <p className="tl-error" role="alert">{t('tools.chmod.invalid')}</p>}
      <div className="tl-table-wrap">
        <table className="tl-table tl-perm">
          <thead><tr><th /><th>{t('tools.chmod.read')}</th><th>{t('tools.chmod.write')}</th><th>{t('tools.chmod.exec')}</th></tr></thead>
          <tbody>
            {['owner', 'group', 'other'].map((who) => (
              <tr key={who}>
                <th scope="row">{t(`tools.chmod.${who}`)}</th>
                {['r', 'w', 'x'].map((b) => (
                  <td key={b}><input type="checkbox" checked={perms[who][b]} onChange={() => flip(who, b)} aria-label={`${t(`tools.chmod.${who}`)} ${b}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tl-checks">
        {[[4, 'setuid'], [2, 'setgid'], [1, 'sticky']].map(([bit, k]) => (
          <label key={k}><input type="checkbox" checked={!!(perms.special & bit)} onChange={() => flipSpecial(bit)} /> {t(`tools.chmod.${k}`)}</label>
        ))}
        <label><input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} /> {t('tools.chmod.recursive')}</label>
      </div>
      <Result rows={[[t('tools.chmod.octal'), octal], [t('tools.chmod.symbolic'), symbolic]]} />
      <div className="tl-code-row"><code>{command}</code><Copy text={command} /></div>
      {octal.endsWith('777') && <p className="tl-warn">{t('tools.chmod.warn_777')}</p>}
    </>
  );
};

/* ── nginx ── */
export const NginxTool = () => {
  const { t } = useTranslation();
  const [c, setC] = useState({ domain: 'example.com', upstream: 'http://127.0.0.1:8080', spaRoot: '', maxBody: 50, ssl: true, websocket: false, gzip: true, hsts: true });
  const set = (k) => (e) => setC((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const conf = buildNginx({ ...c, maxBody: num(c.maxBody) });

  return (
    <>
      <div className="tl-grid">
        <label className="tl-field"><span>{t('tools.nginx.domain')}</span><input value={c.domain} onChange={set('domain')} spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.nginx.upstream')}</span><input value={c.upstream} onChange={set('upstream')} spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.nginx.root')}</span><input value={c.spaRoot} onChange={set('spaRoot')} placeholder="/var/www/html" spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.nginx.body')}</span><input type="number" min="0" value={c.maxBody} onChange={set('maxBody')} /></label>
      </div>
      <div className="tl-checks">
        {['ssl', 'websocket', 'gzip', 'hsts'].map((k) => (
          <label key={k}><input type="checkbox" checked={c[k]} disabled={k === 'hsts' && !c.ssl} onChange={set(k)} /> {t(`tools.nginx.${k}`)}</label>
        ))}
      </div>
      <div className="tl-code-head"><h3 className="tl-sub">{`${c.domain || 'example.com'}.conf`}</h3><Copy text={conf} /></div>
      <pre className="tl-pre"><code>{conf}</code></pre>
      <p className="tl-note">{t('tools.nginx.after')}</p>
    </>
  );
};

/* ── 전송 시간 ── */
export const TransferTool = () => {
  const { t } = useTranslation();
  const [size, setSize] = useState(1);
  const [sizeUnit, setSizeUnit] = useState('TB');
  const [speed, setSpeed] = useState(1);
  const [speedUnit, setSpeedUnit] = useState('Gbps');
  const [overhead, setOverhead] = useState(10);
  const sec = transferSeconds({ size: num(size), sizeUnit, speed: num(speed), speedUnit, overhead: Math.min(90, Math.max(0, num(overhead))) });

  return (
    <>
      <div className="tl-grid">
        <div className="tl-field tl-pair">
          <label htmlFor="tl-size">{t('tools.transfer.size')}</label>
          <div>
            <input id="tl-size" type="number" min="0" value={size} onChange={(e) => setSize(e.target.value)} />
            <select aria-label={t('tools.transfer.size')} value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value)}>
              {['MB', 'GB', 'TB', 'GiB', 'TiB'].map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        </div>
        <div className="tl-field tl-pair">
          <label htmlFor="tl-speed">{t('tools.transfer.speed')}</label>
          <div>
            <input id="tl-speed" type="number" min="0" value={speed} onChange={(e) => setSpeed(e.target.value)} />
            <select aria-label={t('tools.transfer.speed')} value={speedUnit} onChange={(e) => setSpeedUnit(e.target.value)}>
              {['Mbps', 'Gbps', 'MB/s', 'GB/s'].map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        </div>
        <label className="tl-field">
          <span>{t('tools.transfer.overhead')}</span>
          <input type="number" min="0" max="90" value={overhead} onChange={(e) => setOverhead(e.target.value)} />
        </label>
      </div>
      {sec == null
        ? <p className="tl-error" role="alert">{t('tools.transfer.invalid')}</p>
        : (
          <p className="tl-big">
            {formatDuration(sec).map((p) => `${p.v}${t(`tools.transfer.u_${p.u}`)}`).join(' ')}
          </p>
        )}
      <p className="tl-note">{t('tools.transfer.note')}</p>
    </>
  );
};

/* ── 포트 번호 조회 ── */
export const PortsTool = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'ko';
  const [q, setQ] = useState('');
  const [riskyOnly, setRiskyOnly] = useState(false);
  const rows = searchPorts(q, lang).filter((p) => !riskyOnly || p[5]);
  const one = /^\d+$/.test(q.trim()) ? Number(q.trim()) : null;
  const risky = one != null && rows.length === 1 && rows[0][0] === one && rows[0][5];
  const cmd = one != null && one > 0 && one < 65536
    ? [
      `sudo ss -tulnp 'sport = :${one}'        # ${t('tools.ports.cmd_listen')}`,
      `sudo lsof -i :${one}                    # ${t('tools.ports.cmd_proc')}`,
      `nc -zv example.com ${one}               # ${t('tools.ports.cmd_remote')}`,
      ...(risky
        ? [`ssh -L ${one}:127.0.0.1:${one} user@server   # ${t('tools.ports.cmd_tunnel')}`]
        : [`sudo firewall-cmd --add-port=${one}/tcp --permanent && sudo firewall-cmd --reload   # RHEL`, `sudo ufw allow ${one}/tcp               # Ubuntu`]),
    ].join('\n')
    : '';

  return (
    <>
      <div className="tl-grid">
        <label className="tl-field">
          <span>{t('tools.ports.search')}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tools.ports.placeholder')} inputMode="search" />
        </label>
      </div>
      <div className="tl-checks">
        <label><input type="checkbox" checked={riskyOnly} onChange={(e) => setRiskyOnly(e.target.checked)} />{t('tools.ports.risky_only')}</label>
      </div>
      <p className="tl-note">{t('tools.ports.count', { count: rows.length })}</p>
      {rows.length === 0
        ? <p className="tl-error" role="status">{one != null && one > 65535 ? t('tools.ports.out_of_range') : t('tools.ports.none')}</p>
        : (
          <div className="tl-ports" role="table" aria-label={t('tools.ports.name')}>
            <div className="tl-ports-row head" role="row">
              {['port', 'proto', 'service', 'desc'].map((k) => <span key={k} role="columnheader">{t(`tools.ports.col_${k}`)}</span>)}
            </div>
            {rows.map((p) => (
              <div key={p[0]} className={`tl-ports-row ${p[5] ? 'risky' : ''}`} role="row">
                <span role="cell" className="num">{p[0]}</span>
                <span role="cell">{p[1]}</span>
                <span role="cell"><b>{p[2]}</b></span>
                <span role="cell">{p[5] && <em title={t('tools.ports.risky')}>⚠ </em>}{lang === 'en' ? p[4] : p[3]}</span>
              </div>
            ))}
          </div>
        )}
      {cmd && (
        <>
          <div className="tl-code-head">
            <p className="tl-sub">{t('tools.ports.check_title', { n: one })}</p>
            <Copy text={cmd} />
          </div>
          <pre className="tl-pre">{cmd}</pre>
        </>
      )}
      <p className="tl-note">{t('tools.ports.note')}</p>
    </>
  );
};

/* ── HTTP 상태 코드 ── */
export const HttpStatusTool = () => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'ko';
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const rows = searchStatus(q, cls, lang);
  return (
    <>
      <div className="tl-grid">
        <label className="tl-field">
          <span>{t('tools.http.search')}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tools.http.placeholder')} />
        </label>
      </div>
      <div className="tl-seg-row" role="radiogroup" aria-label={t('tools.http.class')}>
        {['', ...STATUS_CLASSES].map((c) => (
          <button key={c || 'all'} type="button" role="radio" aria-checked={cls === c} className={`tl-copy ${cls === c ? 'is-on' : ''}`} onClick={() => setCls(c)}>
            {c ? `${c}xx ${t(`tools.http.class_${c}`)}` : t('tools.http.all')}
          </button>
        ))}
      </div>
      {rows.length === 0
        ? <p className="tl-error" role="status">{t('tools.http.none')}</p>
        : (
          <ul className="tl-http">
            {rows.map((s) => (
              <li key={s[0]} className={`c${String(s[0])[0]}`}>
                <span className="code">{s[0]}</span>
                <div>
                  <b>{s[1]}</b>{s[4] && <small>{t('tools.http.nonstandard')}</small>}
                  <p>{lang === 'en' ? s[3] : s[2]}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      <p className="tl-note">{t('tools.http.note')}</p>
    </>
  );
};

/* ── systemd 서비스 파일 ── */
export const SystemdTool = () => {
  const { t } = useTranslation();
  const [c, setC] = useState({
    name: 'myapp', desc: 'My Spring Boot app', user: 'app', workdir: '/opt/myapp',
    exec: '/usr/bin/java -Xmx512m -jar /opt/myapp/app.jar', envFile: '', env: 'SPRING_PROFILES_ACTIVE=prod',
    restart: 'on-failure', hardening: true, memoryMax: '',
  });
  const set = (k) => (e) => setC((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const { unit, text, warnings } = buildSystemd(c);
  const cmds = systemdCommands(unit);
  return (
    <>
      <div className="tl-grid">
        <label className="tl-field"><span>{t('tools.systemd.unit_label')}</span><input value={c.name} onChange={set('name')} spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.systemd.desc_label')}</span><input value={c.desc} onChange={set('desc')} /></label>
        <label className="tl-field"><span>{t('tools.systemd.user')}</span><input value={c.user} onChange={set('user')} spellCheck="false" /></label>
        <label className="tl-field"><span>{t('tools.systemd.workdir')}</span><input value={c.workdir} onChange={set('workdir')} spellCheck="false" /></label>
      </div>
      <label className="tl-field"><span>{t('tools.systemd.exec')}</span><input value={c.exec} onChange={set('exec')} spellCheck="false" /></label>
      <div className="tl-grid">
        <label className="tl-field"><span>{t('tools.systemd.env')}</span><textarea rows={3} value={c.env} onChange={set('env')} spellCheck="false" placeholder="KEY=value" /></label>
        <label className="tl-field"><span>{t('tools.systemd.env_file')}</span><input value={c.envFile} onChange={set('envFile')} placeholder="/etc/myapp.env" spellCheck="false" /></label>
        <label className="tl-field">
          <span>{t('tools.systemd.restart')}</span>
          <select value={c.restart} onChange={set('restart')}>
            {['on-failure', 'always', 'no'].map((r) => <option key={r} value={r}>{t(`tools.systemd.restart_${r.replace('-', '_')}`)}</option>)}
          </select>
        </label>
        <label className="tl-field"><span>{t('tools.systemd.memory')}</span><input value={c.memoryMax} onChange={set('memoryMax')} placeholder="512M" spellCheck="false" /></label>
      </div>
      <div className="tl-checks">
        <label><input type="checkbox" checked={c.hardening} onChange={set('hardening')} /> {t('tools.systemd.hardening')}</label>
      </div>
      {warnings.map((w) => <p key={w} className="tl-error" role="status">{t(`tools.systemd.w_${w}`)}</p>)}
      <div className="tl-code-head"><h3 className="tl-sub">{`/etc/systemd/system/${unit}.service`}</h3><Copy text={text} /></div>
      <pre className="tl-pre"><code>{text}</code></pre>
      <div className="tl-code-head"><h3 className="tl-sub">{t('tools.systemd.apply')}</h3><Copy text={cmds} /></div>
      <pre className="tl-pre"><code>{cmds}</code></pre>
      <p className="tl-note">{t('tools.systemd.note')}</p>
      <UnitCheck />
    </>
  );
};

const CHK_ORDER = { bad: 0, warn: 1, info: 2, ok: 3 };
/* 가지고 있는 유닛 파일 점검 (브라우저 안에서만) */
const UnitCheck = () => {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const r = useMemo(() => (text.trim() ? checkUnit(text) : null), [text]);
  const items = r ? [...r.items].sort((a, b) => CHK_ORDER[a.status] - CHK_ORDER[b.status]) : [];
  const count = (st) => items.filter((x) => x.status === st).length;
  return (
    <section className="tl-unitchk">
      <h3 className="tl-sub">{t('tools.systemd.check_title')}</h3>
      <label className="tl-field">
        <span>{t('tools.systemd.check_input')}</span>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" placeholder="[Unit]&#10;Description=..." />
      </label>
      <div className="tl-checks">
        <button type="button" className="tl-copy" onClick={() => setText(UNIT_SAMPLE)}>{t('tools.systemd.check_sample')}</button>
        {text && <button type="button" className="tl-copy" onClick={() => setText('')}>{t('tools.systemd.check_clear')}</button>}
      </div>
      <p className="tl-note">{t('tools.sshd.privacy')}</p>
      {r && (
        <>
          <div className="tl-chk-sum" role="status">
            <span className="bad">{t('tools.sshd.s_bad')} {count('bad')}</span>
            <span className="warn">{t('tools.sshd.s_warn')} {count('warn')}</span>
            <span className="ok">{t('tools.sshd.s_ok')} {count('ok')}</span>
          </div>
          <ul className="tl-chk-list">
            {items.map((x) => (
              <li key={x.id} className={`tl-chk-${x.status}`}>
                <div className="tl-chk-head">
                  <span className="tl-chk-badge">{t(`tools.sshd.s_${x.status}`)}</span>
                  <code>{x.key}</code>
                  <span className="tl-chk-val">{x.value}{x.line ? ` · ${x.line}${t('tools.sshd.line')}` : ''}</span>
                </div>
                <p>{x.why}</p>
              </li>
            ))}
          </ul>
          <div className="tl-code-head"><h3 className="tl-sub">{t('tools.systemd.check_verify')}</h3><Copy text={UNIT_VERIFY} /></div>
          <pre className="tl-pre"><code>{UNIT_VERIFY}</code></pre>
        </>
      )}
    </section>
  );
};

/* ── docker run → compose ── */
const COMPOSE_SAMPLE = `docker run -d --name web \\
  -p 8080:80 \\
  -v /srv/html:/usr/share/nginx/html:ro \\
  -v nginx-cache:/var/cache/nginx \\
  -e TZ=Asia/Seoul \\
  --restart unless-stopped \\
  nginx:1.27`;

export const ComposeTool = () => {
  const { t } = useTranslation();
  const [cmd, setCmd] = useState(COMPOSE_SAMPLE);
  const r = useMemo(() => (cmd.trim() ? dockerRunToCompose(cmd) : null), [cmd]);
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.compose.input')}</span>
        <textarea rows={8} value={cmd} onChange={(e) => setCmd(e.target.value)} spellCheck="false" />
      </label>
      {r?.error && <p className="tl-error" role="alert">{t(`tools.compose.e_${r.error}`, { flag: r.detail })}</p>}
      {r && !r.error && (
        <>
          {r.warnings.length > 0 && <p className="tl-error" role="status">{t('tools.compose.unknown', { flags: r.warnings.join(', ') })}</p>}
          {r.notes.map((n) => <p key={n} className="tl-note">{t(`tools.compose.n_${n}`)}</p>)}
          <div className="tl-code-head"><h3 className="tl-sub">compose.yaml</h3><Copy text={r.yaml} /></div>
          <pre className="tl-pre"><code>{r.yaml}</code></pre>
          <p className="tl-note">{t('tools.compose.run', { service: r.service })}</p>
        </>
      )}
    </>
  );
};

/* ── 접속 로그 분석 ── */
const LOG_SAMPLE = [
  '203.0.113.5 - - [19/Dec/2026:10:15:32 +0900] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0" 0.012',
  '203.0.113.5 - - [19/Dec/2026:10:15:33 +0900] "GET /assets/index.js HTTP/1.1" 200 61234 "https://example.com/" "Mozilla/5.0" 0.004',
  '198.51.100.7 - - [19/Dec/2026:10:16:01 +0900] "POST /api/login HTTP/1.1" 502 157 "-" "Mozilla/5.0" 60.001',
  '198.51.100.7 - - [19/Dec/2026:10:16:09 +0900] "POST /api/login HTTP/1.1" 502 157 "-" "Mozilla/5.0" 60.002',
  '192.0.2.44 - - [19/Dec/2026:10:16:12 +0900] "GET /wp-login.php HTTP/1.1" 404 153 "-" "python-requests/2.31" 0.001',
  '192.0.2.44 - - [19/Dec/2026:10:16:13 +0900] "GET /.env HTTP/1.1" 404 153 "-" "python-requests/2.31" 0.001',
  '203.0.113.9 - - [19/Dec/2026:10:17:40 +0900] "GET /api/posts?page=2 HTTP/1.1" 200 2048 "-" "Mozilla/5.0" 1.245',
].join('\n');

const LogTable = ({ title, rows, render }) => (
  rows.length > 0 && (
    <div className="tl-logbox">
      <h3 className="tl-sub">{title}</h3>
      <table className="tl-table">
        <tbody>{rows.map((r, i) => <tr key={i}>{render(r)}</tr>)}</tbody>
      </table>
    </div>
  )
);

export const LogTool = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(LOG_SAMPLE);
  const a = useMemo(() => (text.trim() ? analyzeLog(text) : null), [text]);
  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text().then(setText);
    e.target.value = '';
  };
  const pct = (n) => (a?.parsed ? `${((n / a.parsed) * 100).toFixed(1)}%` : '-');
  return (
    <>
      <label className="tl-field">
        <span>{t('tools.logs.input')}</span>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" wrap="off" />
      </label>
      <div className="tl-row">
        <label className="tl-copy tl-file">{t('tools.logs.file')}<input type="file" accept=".log,.txt,text/plain" onChange={onFile} /></label>
        <button type="button" className="tl-copy" onClick={() => setText('')}>{t('tools.logs.clear')}</button>
      </div>
      {a && a.parsed === 0 && <p className="tl-error" role="alert">{t('tools.logs.none')}</p>}
      {a && a.parsed > 0 && (
        <>
          <p className="tl-note">
            {t('tools.logs.summary', { parsed: a.parsed.toLocaleString(), total: a.total.toLocaleString(), size: formatBytes(a.bytes), bots: pct(a.bots) })}
            {a.first && a.last && ` ${t('tools.logs.range', { from: a.first.toLocaleString(), to: a.last.toLocaleString() })}`}
          </p>
          {a.truncated && <p className="tl-error">{t('tools.logs.truncated', { max: MAX_LINES.toLocaleString() })}</p>}
          {a.bad.length > 0 && <p className="tl-error">{t('tools.logs.bad', { n: a.total - a.parsed })} <code>{a.bad[0]}</code></p>}
          <div className="tl-logclasses">
            {['2', '3', '4', '5'].map((c) => (
              <div key={c} className={`c${c}`}><b>{a.classes[c] || 0}</b><span>{c}xx · {pct(a.classes[c] || 0)}</span></div>
            ))}
          </div>
          <div className="tl-loggrid">
            <LogTable title={t('tools.logs.status')} rows={a.status} render={([s, n]) => <><td>{s}</td><td>{n}</td><td>{pct(n)}</td></>} />
            <LogTable title={t('tools.logs.err_minutes')} rows={a.errMinutes} render={([m, n]) => <><td>{m}</td><td>{n}</td></>} />
            <LogTable title={t('tools.logs.errors')} rows={a.errors} render={([p, n]) => <><td className="tl-wrap">{p}</td><td>{n}</td></>} />
            <LogTable title={t('tools.logs.paths')} rows={a.paths} render={([p, n]) => <><td className="tl-wrap">{p}</td><td>{n}</td></>} />
            <LogTable title={t('tools.logs.ips')} rows={a.ips} render={([p, n]) => <><td>{p}</td><td>{n}</td><td>{pct(n)}</td></>} />
            <LogTable title={t('tools.logs.slow')} rows={a.slow} render={([s, p, st]) => <><td>{s.toFixed(3)}s</td><td className="tl-wrap">{p}</td><td>{st}</td></>} />
            <LogTable title={t('tools.logs.uas')} rows={a.uas} render={([u, n]) => <><td className="tl-wrap">{u}</td><td>{n}</td></>} />
          </div>
          {!a.hasRequestTime && <p className="tl-note">{t('tools.logs.no_rt')}</p>}
        </>
      )}
      <p className="tl-note">{t('tools.logs.privacy')}</p>
    </>
  );
};

/* ── YAML ↔ JSON ── */
const YAML_SAMPLE = `services:
  web:
    image: nginx:1.27
    ports:
      - "8080:80"
    environment:
      DEBUG: no
    restart: unless-stopped
`;

export const YamlTool = () => {
  const { t } = useTranslation();
  const [mode, setMode] = useState('y2j');
  const [text, setText] = useState(YAML_SAMPLE);
  const [indent, setIndent] = useState(2);
  const [lib, setLib] = useState(null);
  // js-yaml 은 이 도구를 열 때만 받는다
  useEffect(() => { import('./yamlLogic').then(setLib); }, []);
  const r = useMemo(() => {
    if (!lib || !text.trim()) return null;
    return mode === 'y2j' ? lib.yamlToJson(text, indent) : lib.jsonToYaml(text, indent);
  }, [lib, text, mode, indent]);
  const swap = () => {
    if (r?.ok) setText(r.output);
    setMode((m) => (m === 'y2j' ? 'j2y' : 'y2j'));
  };
  return (
    <>
      <div className="tl-seg-row" role="radiogroup" aria-label={t('tools.yaml.mode')}>
        {['y2j', 'j2y'].map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={`tl-copy ${mode === m ? 'is-on' : ''}`} onClick={() => setMode(m)}>{t(`tools.yaml.${m}`)}</button>
        ))}
        <label className="tl-inline">
          {t('tools.yaml.indent')}
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))}>{[2, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
      </div>
      <label className="tl-field">
        <span>{mode === 'y2j' ? 'YAML' : 'JSON'}</span>
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} spellCheck="false" wrap="off" />
      </label>
      {!lib && <p className="tl-note">{t('tools.yaml.loading')}</p>}
      {r && !r.ok && (
        <div className="tl-error" role="alert">
          {r.error.line ? t('tools.yaml.error_at', { line: r.error.line, column: r.error.column }) : t('tools.yaml.error')} {r.error.message}
          {r.error.snippet && <pre className="tl-pre tl-snippet"><code>{r.error.snippet}</code></pre>}
        </div>
      )}
      {r?.ok && (
        <>
          {r.docs > 1 && <p className="tl-note">{t('tools.yaml.docs', { count: r.docs })}</p>}
          {r.gotchas?.length > 0 && (
            <div className="tl-error" role="status">
              {t('tools.yaml.gotcha_title')}
              <ul>{r.gotchas.map((g) => <li key={g.line}>{t(`tools.yaml.gotcha_${g.kind}`, { line: g.line, value: g.value })}</li>)}</ul>
            </div>
          )}
          <div className="tl-code-head">
            <h3 className="tl-sub">{mode === 'y2j' ? 'JSON' : 'YAML'}</h3>
            <div className="tl-row-tight"><button type="button" className="tl-copy" onClick={swap}>{t('tools.yaml.swap')}</button><Copy text={r.output} /></div>
          </div>
          <pre className="tl-pre"><code>{r.output}</code></pre>
        </>
      )}
      <p className="tl-note">{t('tools.yaml.note')}</p>
    </>
  );
};
