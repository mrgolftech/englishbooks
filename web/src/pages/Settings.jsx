import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { DownloadIcon, ReplayIcon } from '../components/Icons';
import {
  DAILY_GOAL_OPTIONS,
  KID_AVATARS,
  KidAnimalAvatar,
  getSavedDailyGoal,
  getSavedKidAvatar,
  saveDailyGoal,
  saveKidAvatar,
} from '../components/kids/KidsAvatars';
import { KidsStageIcon } from '../components/kids/KidsStageIcons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';
import '../styles/kids/subpages.css';

const GATE_QUESTIONS = [
  { q: '6 × 7 = ?', ans: 42, opts: [36, 42, 48, 54] },
  { q: '8 × 9 = ?', ans: 72, opts: [64, 72, 81, 68] },
  { q: '7 × 8 = ?', ans: 56, opts: [49, 54, 56, 63] },
];

export default function Settings() {
  const { user, isAdmin, preferences, updatePreferences, refreshMe, setToken, logout } = useAuth();
  const pwa = usePwaInstall();
  const { isNativeApp } = useViewport();
  const location = useLocation();
  const forcePwd = Boolean(user?.mustChangePassword || location.state?.mustChangePassword);

  const safeKidName = (name) => (!name || name === '管理员' ? '绘本小读者' : name);

  const [kidAvatar, setKidAvatar] = useState(() => getSavedKidAvatar());
  const [dailyGoal, setDailyGoal] = useState(() => getSavedDailyGoal());
  const [displayName, setDisplayName] = useState(() => safeKidName(user?.displayName));
  const [email, setEmail] = useState(user?.email || '');
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [pwaMsg, setPwaMsg] = useState('');
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });
  const [devices, setDevices] = useState([]);
  const [maxDevices, setMaxDevices] = useState(3);
  const [kidsTab, setKidsTab] = useState(() => (forcePwd ? 'password' : 'profile'));
  const [parentUnlocked, setParentUnlocked] = useState(() => forcePwd);
  const [gateErr, setGateErr] = useState('');
  const [gateIdx, setGateIdx] = useState(0);
  const gateQuiz = useMemo(() => GATE_QUESTIONS[gateIdx % GATE_QUESTIONS.length], [gateIdx]);

  const loadDevices = async () => {
    const res = await apiFetch('/api/user/devices');
    setDevices(res.devices || []);
    if (typeof res.maxDevices === 'number') setMaxDevices(res.maxDevices);
  };

  useEffect(() => {
    setDisplayName(safeKidName(user?.displayName));
    setEmail(user?.email || '');
  }, [user?.displayName, user?.email]);

  useEffect(() => {
    loadDevices().catch(() => {});
  }, []);

  const handleSelectAvatar = (id) => {
    setKidAvatar(id);
    saveKidAvatar(id);
  };

  const handleSelectGoal = (mins) => {
    setDailyGoal(mins);
    saveDailyGoal(mins);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg({ type: '', text: '' });
    try {
      saveKidAvatar(kidAvatar);
      saveDailyGoal(dailyGoal);
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { displayName: displayName.trim(), email: email.trim() },
      });
      await refreshMe();
      setProfileMsg({ type: 'ok', text: '宝贝档案已保存，首页头像与每日目标已同步更新！' });
    } catch (err) {
      setProfileMsg({ type: 'err', text: err?.message || '保存资料失败' });
    }
  };

  const handleInstallPwa = async () => {
    setPwaMsg('');
    const ok = await pwa.promptInstall();
    if (ok) setPwaMsg('已发起桌面应用安装，请在系统弹窗确认。');
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword: curPwd, newPassword: newPwd },
      });
      if (res.token) setToken(res.token);
      setCurPwd('');
      setNewPwd('');
      await refreshMe(res.token);
      await loadDevices();
      setPwdMsg({ type: 'ok', text: '密码修改成功，其他已登录设备已自动下线。' });
    } catch (err) {
      setPwdMsg({ type: 'err', text: err?.message || '修改密码失败' });
    }
  };

  const kickDevice = async (deviceId) => {
    await apiFetch(`/api/user/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    await loadDevices();
  };

  const shownName = !user?.displayName || user.displayName === '管理员' ? '绘本小读者' : user.displayName;
  const isNameDirty = displayName.trim() !== '' && displayName.trim() !== shownName;
  const needParentGate = kidsTab !== 'profile' && !parentUnlocked && !forcePwd;

  return (
    <div className="kids-settings-shell">
      <div className="kids-settings-topbar">
        <div className="kids-settings-htabs" role="tablist" aria-label="设置分类">
          {[
            ['profile', 'kid-card', '宝贝档案'],
            ['password', 'shield', '家长安全'],
            ['devices', 'devices', parentUnlocked ? `在线设备 (${devices.length}/${maxDevices || '∞'})` : '在线设备'],
          ].map(([k, ico, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kidsTab === k}
              className={`kids-settings-htab ${kidsTab === k ? 'active' : ''}`}
              onClick={() => { setKidsTab(k); setGateErr(''); }}
            >
              <KidsStageIcon kind={ico} size={18} />
              <span>{label}</span>
              {k !== 'profile' && !parentUnlocked && (
                <span className="kids-lock-dot" aria-label="家长锁">
                  <KidsStageIcon kind="lock" size={15} />
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="kids-settings-mini-kid">
          <KidAnimalAvatar id={kidAvatar} size={30} />
          <strong>{shownName}</strong>
          <span className="kids-pane-chip">日目标 {dailyGoal} 分</span>
        </div>
      </div>

      <section className="kids-settings-stage" aria-label="设置详情">
        {forcePwd && (
          <div className="banner-err">当前密码为初始密码或管理员已重置，请立即修改为您自己的新密码。</div>
        )}

        {needParentGate && (
          <div className="kids-pane-card kids-parent-gate">
            <div className="kids-parent-gate-intro">
              <div className="kids-parent-gate-mascot">
                <KidAnimalAvatar id={kidAvatar} size={58} />
                <span className="kids-parent-gate-shield-pin" aria-hidden="true">
                  <KidsStageIcon kind="shield" size={24} />
                </span>
              </div>
              <h2>请家长答对小算术解锁</h2>
              <p className="kids-parent-gate-sub">防止宝贝误触账号安全与设备管理</p>
              <span className="kids-parent-gate-kidnote">宝贝可点左上角返回继续看绘本哦</span>
            </div>
            <div className="kids-parent-gate-action">
              <div className="kids-parent-gate-qrow">
                <div className="kids-parent-gate-q">{gateQuiz.q}</div>
                <button
                  type="button"
                  className="kids-parent-gate-swap"
                  onClick={() => { setGateIdx((i) => i + 1); setGateErr(''); }}
                >
                  <ReplayIcon size={15} />
                  <span>换一题</span>
                </button>
              </div>
              <div className="kids-parent-gate-opts">
                {gateQuiz.opts.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className="kids-parent-gate-btn"
                    onClick={() => {
                      if (opt === gateQuiz.ans) {
                        setParentUnlocked(true);
                        setGateErr('');
                      } else {
                        setGateIdx((i) => i + 1);
                        setGateErr('答案不对哦，已为你换了一道新题~');
                      }
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {gateErr && <div className="kids-parent-gate-err">{gateErr}</div>}
            </div>
          </div>
        )}

        {kidsTab === 'profile' && (
          <form onSubmit={saveProfile} className="kids-profile-gallery">
            <div className="kids-pane-card kids-avatar-card">
              <div className="kids-set-head">
                <h2>挑一只陪读小伙伴</h2>
                <span className="kids-pane-chip">点选即时同步首页</span>
              </div>
              <div className="kids-avatar-grid" role="radiogroup" aria-label="选择卡通头像">
                {KID_AVATARS.map((a) => {
                  const active = kidAvatar === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`kids-avatar-opt tone-${a.id} ${active ? 'active' : ''}`}
                      onClick={() => handleSelectAvatar(a.id)}
                    >
                      <KidAnimalAvatar id={a.id} size={56} />
                      <span>{a.name}</span>
                      {active && <span className="kids-avatar-check" aria-hidden="true">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="kids-profile-prefs-row">
              <div className="kids-pane-card kids-pref-card">
                <div className="kids-pref-card-head">
                  <KidsStageIcon kind="kid-card" size={18} />
                  <strong>昵称与每日目标</strong>
                </div>
                <div className="kids-set-field">
                  <span>宝贝昵称</span>
                  <div className="kids-inline-save">
                    <div className="kids-input-edit-wrap">
                      <input
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="绘本小读者"
                        required
                      />
                      <svg className="kids-input-pen" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M16.5 3.5a2.1 2.1 0 013 3L8 18l-4 1 1-4L16.5 3.5z" stroke="#9c846b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    {isNameDirty ? (
                      <button type="submit" className="kids-inline-save-btn dirty">
                        保存昵称
                      </button>
                    ) : (
                      <span className="kids-sync-badge">✓ 已同步</span>
                    )}
                  </div>
                </div>
                <div className="kids-set-field">
                  <span>每日启蒙目标</span>
                  <div className="kids-goal-opts">
                    {DAILY_GOAL_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`kids-goal-opt ${dailyGoal === m ? 'active' : ''}`}
                        onClick={() => handleSelectGoal(m)}
                      >
                        {m} 分
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="kids-pane-card kids-pref-card">
                <div className="kids-pref-card-head">
                  <KidsStageIcon kind="read" size={18} />
                  <strong>绘本阅读偏好</strong>
                </div>
                <div className="kids-set-field">
                  <span>默认字幕显示</span>
                  <div className="kids-goal-opts cols-3">
                    {[
                      ['bilingual', '双语'],
                      ['en', '仅英文'],
                      ['off', '隐藏'],
                    ].map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        className={`kids-goal-opt ${preferences?.captionMode === val ? 'active' : ''}`}
                        onClick={() => updatePreferences({ captionMode: val }).catch(() => {})}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="kids-set-field">
                  <span>绘本朗读翻页</span>
                  <div className="kids-goal-opts cols-2">
                    {[
                      [true, '自动翻页'],
                      [false, '手动翻页'],
                    ].map(([val, lbl]) => (
                      <button
                        key={String(val)}
                        type="button"
                        className={`kids-goal-opt ${Boolean(preferences?.autoTurnPage) === val ? 'active' : ''}`}
                        onClick={() => updatePreferences({ autoTurnPage: val }).catch(() => {})}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {profileMsg.text && <div className={profileMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{profileMsg.text}</div>}
          </form>
        )}

        {!needParentGate && kidsTab === 'password' && (
          <div className="kids-pane-card kids-parent-panel">
            <form onSubmit={changePassword} className="kids-set-section">
              <div className="kids-set-head">
                <h2>账号与密码管理</h2>
                <span className="kids-pane-chip">账号 @{user?.username}</span>
              </div>
              <div className="kids-set-grid">
                <label className="kids-set-field">
                  <span>当前密码</span>
                  <input type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} required />
                </label>
                <label className="kids-set-field">
                  <span>新密码（至少 6 位）</span>
                  <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={6} />
                </label>
              </div>
              {pwdMsg.text && <div className={pwdMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{pwdMsg.text}</div>}
              <div className="kids-set-actions">
                <button type="submit" className="kids-save-btn">更新登录密码</button>
                {isAdmin && (
                  <Link to="/admin" className="kids-book-tool-btn">进入管理后台</Link>
                )}
                {!isNativeApp && pwa.canPrompt && !pwa.isInstalled && (
                  <button type="button" className="kids-book-tool-btn" onClick={handleInstallPwa}>
                    <DownloadIcon size={15} /><span>添加到桌面</span>
                  </button>
                )}
                <button type="button" className="kids-settings-logout sm" onClick={logout}>
                  退出当前账号
                </button>
              </div>
              {pwaMsg && <div className="banner-ok">{pwaMsg}</div>}
            </form>
          </div>
        )}

        {!needParentGate && kidsTab === 'devices' && (
          <div className="kids-pane-card kids-devices-wrap">
            <div className="kids-set-head">
              <h2>已登录设备（{devices.length}{maxDevices > 0 ? ` / ${maxDevices}` : ''}）</h2>
              {maxDevices > 0 && <span className="kids-pane-chip">最多同时在线 {maxDevices} 台</span>}
            </div>
            <div className="kids-pane-scroll">
              {devices.map((d) => (
                <div key={d.deviceId} className="kids-settings-device-row">
                  <div className="kids-device-info">
                    <strong>{d.deviceName || d.deviceId}</strong>
                    {d.isCurrent && <span className="kids-pane-chip ok">当前设备</span>}
                    <div className="kids-device-sub">{d.deviceType} · {d.lastSeenAt}</div>
                  </div>
                  {!d.isCurrent && (
                    <button type="button" className="kids-settings-logout sm" onClick={() => kickDevice(d.deviceId)}>
                      下线
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
