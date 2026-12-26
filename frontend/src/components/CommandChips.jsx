import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { COMMANDS } from '../content/commands';
import { dictEntriesIn } from '../content/commandRefs';
import './CommandChips.css';

/** 절차서·연습 단계 아래 "명령 설명: systemctl · journalctl" — 낯선 명령을 바로 사전에서 본다 */
const CommandChips = ({ code }) => {
  const { t } = useTranslation();
  const list = useMemo(() => dictEntriesIn(code, COMMANDS), [code]);
  if (!list.length) return null;
  return (
    <p className="tn-cmdchips">
      <span>{t('commands.chips')}</span>
      {list.map((c) => <Link key={c.name} to={`/commands/${c.name}`} title={c.summary}>{c.name}</Link>)}
    </p>
  );
};

export default CommandChips;
