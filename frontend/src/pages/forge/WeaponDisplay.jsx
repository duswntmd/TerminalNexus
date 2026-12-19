import WeaponSVG from './WeaponSVG';
import './WeaponDisplay.css';
import { useTranslation } from 'react-i18next';
import { getGrade, getGradeColor, getWeaponDisplayName } from './forgeUtils';
import { ft } from './forgeText';

const WeaponDisplay = ({ equip, enhancing, result }) => {
  const { t } = useTranslation();
  if (!equip) return (
    <div className="wd-empty">
      <div className="wd-empty-icon">⚒️</div>
      <div className="wd-empty-text">{t('forge.ui.wd_buy')}</div>
    </div>
  );

  if (equip.destroyed) return (
    <div className="wd-destroyed">
      <div className="wd-destroyed-icon">💀</div>
      <div className="wd-destroyed-text">{t('forge.ui.wd_destroyed')}</div>
      <div className="wd-destroyed-sub">{t('forge.ui.wd_buy_new')}</div>
    </div>
  );

  const grade    = getGrade(equip.level);
  const color    = getGradeColor(grade);
  const dispName = getWeaponDisplayName(equip.name, equip.level);

  return (
    <div className={`wd-wrap wd-${grade} ${result || ''} ${enhancing ? 'enhancing' : ''}`}>
      <div className="wd-grade-badge" style={{ color }}>{ft(grade)}</div>

      {/* 레벨별 SVG 무기 */}
      <div className="wd-weapon-art">
        {grade === '신화' && <div className="wd-myth-ring" />}
        {grade === '전설' && <div className="wd-flame-aura" />}
        <div
          className={`wd-svg-wrap wd-emoji-${grade}`}
          style={{ filter: `drop-shadow(0 0 14px ${color})` }}
        >
          <WeaponSVG level={equip.level} itemId={equip.id} />
        </div>
        {grade === '영웅' && <div className="wd-magic-circle" />}
      </div>

      <div className="wd-name" style={{ color }}>
        {ft(dispName)}
        <span className="wd-level-badge" style={{ background: color }}>+{equip.level}</span>
      </div>

      <div className="wd-atk">
        {t('forge.ui.atk')} <strong>{Math.floor(equip.baseAtk * (1 + equip.level * 0.18)) + (equip.potentialAtkBonus || 0)}</strong>
        {equip.potentialAtkBonus > 0 && <span style={{color:'#4ade80', fontSize:'0.8rem', marginLeft:'4px'}}>(+{equip.potentialAtkBonus}%)</span>}
      </div>

      <div className="wd-bar-wrap">
        {Array.from({ length: 20 }, (_, i) => (
          <div
            key={i}
            className={`wd-pip ${i < equip.level ? 'filled' : ''}`}
            style={i < equip.level ? { background: color, boxShadow: `0 0 4px ${color}` } : {}}
          />
        ))}
      </div>
      <div className="wd-progress">{equip.level} / 20</div>
    </div>
  );
};

export default WeaponDisplay;
