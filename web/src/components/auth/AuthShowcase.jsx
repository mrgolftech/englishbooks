import StorybookArt from './StorybookArt';
import './AuthShowcase.css';

const SERIES_TAGS = [
  'Bird and Kip',
  'Sam and Lucky',
  'Space Patrol',
  'Peter Rabbit',
  'Wacky Ricky',
  'Big Green Forest',
];

const HIGHLIGHTS = [
  { value: '438 册', label: '6 套经典分级绘本' },
  { value: '双音轨', label: '动画原声 + 分页精读' },
  { value: '点词精讲', label: '美式音标与智能复习' },
];

export default function AuthShowcase({ mode = 'login' }) {
  return (
    <section className="auth-showcase" aria-label="趣听绘本平台特色">
      <div className="showcase-top">
        <div className="showcase-brand">
          <img src="/logo-mark.svg" alt="趣听绘本 LittleRead" className="showcase-logo" />
          <div className="showcase-brand-text">
            <span className="showcase-name">趣听绘本</span>
            <span className="showcase-en">LittleRead</span>
          </div>
        </div>
        <span className="showcase-pill">
          <span className="pill-dot" />
          {mode === 'register' ? '受邀制家庭书房' : '英语有声绘本馆'}
        </span>
      </div>

      <div className="showcase-copy">
        <h2 className="showcase-headline">
          翻开每一页，
          <br />
          听见<span className="headline-accent">会发光的英语故事</span>
        </h2>
        <p className="showcase-desc">
          专为亲子英语启蒙打造的私密有声绘本馆——动画原声自动翻页、逐页跟读、点词查美音与智能生词复习，陪伴孩子每天轻松磨耳朵。
        </p>
      </div>

      <StorybookArt />

      <div className="showcase-bottom">
        <div className="showcase-stats">
          {HIGHLIGHTS.map((item) => (
            <div key={item.value} className="stat-tile">
              <div className="stat-val">{item.value}</div>
              <div className="stat-lbl">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="showcase-series" aria-label="收录系列">
          {SERIES_TAGS.map((name) => (
            <span key={name} className="series-chip">
              {name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
