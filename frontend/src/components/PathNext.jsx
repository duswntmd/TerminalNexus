import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { pathsWith, stepPath } from '../content/paths';
import './PathNext.css';

// 글·절차서·연습 끝에서 학습 경로의 다음 단계로 바로 잇는 칸. 어느 경로에도 없는 화면이면 아무것도 그리지 않는다
const PathNext = ({ kind, slug }) => {
  const { t } = useTranslation();
  const list = pathsWith(kind, slug);
  if (!list.length) return null;
  return (
    <nav className="tn-pathnext" aria-label={t('paths.next_step')}>
      <h2>{t('paths.next_step')}</h2>
      {list.map(({ path, index, next }) => (
        <div key={path.slug} className="tn-pathnext-row">
          <Link to={`/paths#${path.slug}`} className="tn-pathnext-path">{path.title} <span>{index + 1}/{path.steps.length}</span></Link>
          {next ? (
            <Link to={stepPath(next)} className="tn-pathnext-go">
              <em>{t(`paths.kind_${next[0]}`)}</em>
              <b>{next[2]}</b>
              <i aria-hidden="true">→</i>
            </Link>
          ) : <p className="tn-pathnext-end">{t('paths.last_step')}</p>}
        </div>
      ))}
    </nav>
  );
};

export default PathNext;
