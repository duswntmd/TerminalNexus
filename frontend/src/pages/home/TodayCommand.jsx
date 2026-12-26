import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CodeBlock from '../../components/CodeBlock';

// 홈 "오늘의 명령어": 한국 날짜로 하루에 하나씩 돌아가며 보여 준다. 사전 데이터는 첫 화면 파일에 넣지 않고 따로 받는다
const dayIndex = (now = Date.now()) => Math.floor((now + 9 * 3600 * 1000) / 86400000);

const TodayCommand = () => {
  const { t } = useTranslation();
  const [c, setC] = useState(null);
  useEffect(() => {
    let alive = true;
    import('../../content/commands').then(({ COMMANDS }) => {
      if (alive) setC(COMMANDS[(dayIndex() * 7) % COMMANDS.length]); // 7 을 곱해 분류가 섞이게
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!c) return null;
  const [cmd, desc] = c.ex[0];
  return (
    <section className="hm-guides hm-today" aria-labelledby="hm-today-title">
      <div className="hm-wrap">
        <header className="hm-sec-head">
          <h2 id="hm-today-title">{t('home.today_cmd')}</h2>
          <Link to="/commands" className="panel-more">{t('home.today_all')} →</Link>
        </header>
        <div className="hm-today-card">
          <div className="hm-today-main">
            <Link to={`/commands/${c.name}`} className="hm-today-name"><code>{c.name}</code></Link>
            <p>{c.summary}</p>
            <p className="hm-today-ex">{desc}</p>
            <CodeBlock code={cmd} />
          </div>
          <div className="hm-today-tip">
            <strong>{t('commands.tip')}</strong>
            <p>{c.tip.replace(/`/g, '')}</p>
            <Link to={`/commands/${c.name}`} className="panel-more">{t('home.today_more', { name: c.name })} →</Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TodayCommand;
