import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isBookmarked, toggleBookmark } from '../lib/bookmarks';
import './BookmarkButton.css';

/** 글·절차서·연습 머리의 "저장" 버튼. 저장한 것은 /my 에 모인다 */
const BookmarkButton = ({ path, title, kind }) => {
  const { t } = useTranslation();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(isBookmarked(path));
    sync();
    window.addEventListener('tn-learn-merged', sync);
    return () => window.removeEventListener('tn-learn-merged', sync);
  }, [path]);
  return (
    <button type="button" className={`tn-bm ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setOn(toggleBookmark({ path, title, kind }))}>
      <span aria-hidden="true">{on ? '★' : '☆'}</span>{on ? t('my.saved') : t('my.save')}
    </button>
  );
};

export default BookmarkButton;
