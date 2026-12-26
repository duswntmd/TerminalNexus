import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { practiceFor } from './relatedPracticeList';

// 개념 → 실제 작업으로 이어지게. 절차서 데이터는 크므로 글을 먼저 그리고 뒤에서 받는다
const RelatedPractice = ({ slug }) => {
  const { t } = useTranslation();
  const [list, setList] = useState([]);
  useEffect(() => {
    let alive = true;
    Promise.all([import('../../content/playbooks'), import('../../content/drills')])
      .then(([{ PLAYBOOKS }, { DRILLS }]) => { if (alive) setList(practiceFor(slug, PLAYBOOKS, DRILLS).slice(0, 6)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [slug]);
  if (!list.length) return null;
  return (
    <nav className="ln-practice" aria-label={t('learn.practice')}>
      <h2>{t('learn.practice')}</h2>
      {list.map((x) => (
        <Link key={x.to} to={x.to}>
          <em>{t(x.kind === 'playbook' ? 'nav.playbook.name' : 'nav.drill.name')}</em>
          <span>{x.title}</span>
        </Link>
      ))}
    </nav>
  );
};

export default RelatedPractice;
