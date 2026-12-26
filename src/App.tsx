import { useState } from 'react'
import OkeyTable from './games/okey/OkeyTable'
import BackgammonTable from './games/tavla/BackgammonTable'
import Okey101Table from './games/101/Okey101Table'
import {
  ArrowRight, Bell, ChevronDown, CircleHelp, Crown, Gamepad2, Gem,
  Gift, History, Home, Menu, MessageCircle, Search, ShieldCheck,
  Sparkles, Star, Trophy, Users, X
} from 'lucide-react'

type GameKey = 'okey' | '101' | 'tavla'

const games: { key: GameKey; name: string; subtitle: string; players: string; tag: string; icon: string }[] = [
  { key: 'okey', name: 'Klasik Okey', subtitle: 'Taşlarını diz, doğru anı yakala.', players: '2.486 oyuncu masada', tag: 'En sevilen', icon: '◈' },
  { key: '101', name: '101 Okey', subtitle: 'Serilerini aç, stratejini konuştur.', players: '1.274 oyuncu masada', tag: 'Strateji', icon: '▦' },
  { key: 'tavla', name: 'Tavla', subtitle: 'Zarların sesini duy, rakibini geç.', players: '862 oyuncu masada', tag: 'Klasik', icon: '⚄' },
]

const sampleTiles = [
  ['3', 'red'], ['4', 'red'], ['5', 'red'], ['8', 'blue'], ['8', 'black'], ['8', 'orange'], ['11', 'blue']
] as const

function App() {
  const [activeGame, setActiveGame] = useState<GameKey>('okey')
  const [activeNav, setActiveNav] = useState('Keşfet')
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [showTable, setShowTable] = useState(false)
  const [showPreview, setShowPreview] = useState<Exclude<GameKey, 'okey'> | null>(null)

  const chooseGame = (key: GameKey) => {
    setActiveGame(key)
    if (key === 'okey') {
      setShowTable(true)
      setNotice('Klasik Okey deneme masası açıldı.')
    } else {
      setShowPreview(key)
      setNotice(`${games.find((game) => game.key === key)?.name} oyun sayfası açıldı.`)
    }
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={() => setActiveNav('Keşfet')}>
          <span className="brand-mark"><span>O</span></span>
          <span>OKEY<span className="brand-light">ARENA</span><small>OYUNUN YENİ ADRESİ</small></span>
        </a>
        <div className="side-label">MENÜ</div>
        <nav className="side-nav">
          {[
            { label: 'Keşfet', icon: Home },
            { label: 'Oyunlar', icon: Gamepad2 },
            { label: 'Turnuvalar', icon: Trophy },
            { label: 'Arkadaşlar', icon: Users },
            { label: 'Mesajlar', icon: MessageCircle },
          ].map(({ label, icon: Icon }) => (
            <button key={label} className={activeNav === label ? 'nav-item selected' : 'nav-item'} onClick={() => { setActiveNav(label); setMenuOpen(false) }}>
              <Icon size={18} /><span>{label}</span>{label === 'Mesajlar' && <i className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="side-label side-label-spaced">KİŞİSEL</div>
        <nav className="side-nav">
          <button className="nav-item" onClick={() => setNotice('Profil alanı geliştirme aşamasında.')}><Crown size={18} /><span>Profilim</span></button>
          <button className="nav-item" onClick={() => setNotice('Ödüller alanı geliştirme aşamasında.')}><Gift size={18} /><span>Ödüller</span></button>
          <button className="nav-item" onClick={() => setNotice('Geçmiş oyunlar alanı geliştirme aşamasında.')}><History size={18} /><span>Oyun geçmişi</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={18} /></div><strong>Yardıma mı ihtiyacın var?</strong><p>Oyunlar ve platform hakkında merak ettiklerin.</p><button onClick={() => setNotice('Yardım merkezi yakında burada olacak.')}>Yardım merkezi <ArrowRight size={14} /></button></div>
          <div className="sidebar-foot"><ShieldCheck size={14} /> Güvenli ve adil oyun deneyimi</div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Menüyü aç" onClick={() => setMenuOpen(true)}><Menu /></button>
          <div className="breadcrumb">Ana sayfa <span>/</span> <b>{activeNav}</b></div>
          <div className="top-actions">
            <button className="icon-button search-button" aria-label="Ara" onClick={() => setNotice('Arama özelliği yakında açılacak.')}><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Bildirimler" onClick={() => setNotice('Yeni bildirimin yok.')}><Bell size={18} /><i /></button>
            <div className="top-divider" />
            <button className="profile-chip" onClick={() => setNotice('Misafir hesabıyla geziniyorsun. Kayıt ve giriş yakında açılacak.')}><span className="avatar">M</span><span className="profile-name">Misafir oyuncu<small>Hesap oluştur</small></span><ChevronDown size={15} /></button>
          </div>
        </header>

        {showTable ? <OkeyTable onExit={() => setShowTable(false)} /> : showPreview === '101' ? <Okey101Table onExit={() => setShowPreview(null)} /> : showPreview === 'tavla' ? <BackgammonTable onExit={() => setShowPreview(null)} /> : showPreview ? <GamePreview game={showPreview} onExit={() => setShowPreview(null)} /> : <div className="content">
          <section className="welcome-row">
            <div><div className="eyebrow"><Sparkles size={14} /> ARENAYA HOŞ GELDİN</div><h1>Oyunun keyfi, <em>burada.</em></h1><p>Favori oyununu seç, masanı bul ve eğlenceye katıl.</p></div>
            <div className="welcome-actions"><div className="online-pill"><span /> <b>4.622</b> oyuncu çevrimiçi</div><button className="primary-button" onClick={() => setNotice('Hızlı eşleşme altyapısı hazırlanıyor.')} >Hemen oyna <ArrowRight size={17} /></button></div>
          </section>

          <section className="hero-panel">
            <div className="hero-copy"><div className="hero-kicker"><span /> OKEY ARENA DENEYİMİ</div><h2>Her el yeni bir<br /><em>heyecan.</em></h2><p>Arkadaşlarınla buluş, yeni rakiplerle tanış. Okey, 101 ve tavla keyfi tek arenada.</p><button className="hero-button" onClick={() => document.getElementById('games')?.scrollIntoView({ behavior: 'smooth' })}>Oyunları keşfet <ArrowRight size={16} /></button><div className="hero-stats"><div><strong>3</strong><span>Oyun modu</span></div><i /><div><strong>7/24</strong><span>Oyun keyfi</span></div><i /><div><strong>∞</strong><span>Eğlence</span></div></div></div>
            <div className="table-art" aria-label="Okey taşları illüstrasyonu"><div className="table-glow" /><div className="table-ring ring-one" /><div className="table-ring ring-two" /><div className="tile-rack"><div className="rack-label">ŞANSLI ELİNİ BUL</div><div className="tiles">{sampleTiles.map(([number, color], index) => <div className={`tile tile-${color}`} key={index}><b>{number}</b><small>●</small></div>)}</div><div className="rack-shadow" /></div><div className="floating-chip chip-top"><Star size={13} fill="currentColor" /> Şans senden yana</div><div className="floating-chip chip-bottom"><Gem size={14} /> Arena ruhu</div></div>
            <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
          </section>

          <section className="games-section" id="games">
            <div className="section-heading"><div><div className="eyebrow">SENİN MASAN, SENİN KURALLARIN</div><h2>Oyununu seç</h2><p>Bir oyun seç ve arenadaki yerini al.</p></div><button className="text-button" onClick={() => setActiveNav('Oyunlar')}>Tüm oyunlar <ArrowRight size={15} /></button></div>
            <div className="game-grid">
              {games.map((game, index) => <button key={game.key} className={`game-card game-${game.key} ${activeGame === game.key ? 'game-active' : ''}`} onClick={() => chooseGame(game.key)}>
                <div className="game-card-top"><span className="game-symbol">{game.icon}</span><span className="game-tag">{game.tag}</span></div>
                <div className="game-card-content"><h3>{game.name}</h3><p>{game.subtitle}</p><div className="game-card-foot"><span><i />{game.players}</span><span className="round-arrow"><ArrowRight size={17} /></span></div></div>
                {index === 0 && <div className="mini-tile mini-one">7</div>}{index === 1 && <div className="mini-tile mini-two">10</div>}{index === 2 && <div className="dice-art">⚄</div>}
              </button>)}
            </div>
          </section>

          <section className="lower-grid">
            <div className="feature-panel"><div className="feature-icon"><Users size={20} /></div><div><span className="eyebrow">BİRLİKTE DAHA GÜZEL</span><h3>Arkadaşlarınla aynı masada buluş.</h3><p>Özel odalar, davetler ve canlı sohbet özellikleriyle oyun keyfini paylaş.</p><button onClick={() => setNotice('Arkadaş sistemi geliştirme aşamasında.')}>Sosyal özellikleri keşfet <ArrowRight size={15} /></button></div><div className="feature-decoration">✦</div></div>
            <div className="rank-panel"><div className="rank-head"><div><span className="eyebrow">REKABETİN ADRESİ</span><h3>Arena sıralaması</h3></div><Trophy size={21} /></div><div className="rank-empty"><div className="rank-cup"><Trophy size={22} /></div><strong>Zirve seni bekliyor</strong><p>Oyunlara katıl, puanlarını topla ve liderlik tablosunda yerini al.</p></div></div>
          </section>
          <footer><span>© 2026 Okey Arena</span><span>Adil oyun · Saygı · Eğlence</span><button onClick={() => setNotice('Gizlilik ve kullanım koşulları hazırlanıyor.')}>Gizlilik ve koşullar</button></footer>
        </div>}
      </main>
      {notice && <div className="toast" role="status">{notice}<button aria-label="Bildirimi kapat" onClick={() => setNotice('')}><X size={15} /></button></div>}
    </div>
  )
}


function GamePreview({ game, onExit }: { game: Exclude<GameKey, 'okey'>; onExit: () => void }) {
  const is101 = game === '101'
  return <div className="content game-preview">
    <button className="text-button" onClick={onExit}><ArrowRight size={15} style={{ transform: 'rotate(180deg)' }} /> Oyunlara dön</button>
    <section className="welcome-row"><div><div className="eyebrow">OKEY ARENA · OYUN MODU</div><h1>{is101 ? '101 Okey' : 'Tavla'}</h1><p>{is101 ? 'Serilerini aç, taşlarını işle ve 101 puanlık stratejini kur.' : 'Zarını at, pullarını doğru taşı ve rakibinden önce topla.'}</p></div><span className="game-tag">GELİŞTİRİLİYOR</span></section>
    <section className={`hero-panel preview-board ${is101 ? 'preview-101' : 'preview-tavla'}`}>
      {is101 ? <div className="preview-racks"><div className="preview-rack"><b>PER AÇMA</b><div className="preview-tiles"><i>3</i><i>4</i><i>5</i></div></div><div className="preview-rack"><b>AYNI SAYI</b><div className="preview-tiles"><i>8</i><i>8</i><i>8</i></div></div><div className="preview-rack"><b>İŞLEME</b><div className="preview-tiles"><i>10</i><i>11</i><i>12</i></div></div></div>
      : <div className="backgammon-board"><div className="board-half">{Array.from({length:12},(_,i)=><i key={i} className={i%2?'point-light':'point-dark'} />)}</div><div className="board-bar"/><div className="board-half board-bottom">{Array.from({length:12},(_,i)=><i key={i} className={i%2?'point-dark':'point-light'} />)}</div><div className="checkers checker-a">15</div><div className="checkers checker-b">15</div></div>}
      <div className="preview-board-caption">{is101 ? '101 OKEY MASA TASARIMI' : 'TAVLA MASA TASARIMI'} · ÖN İZLEME</div>
    </section>
    <section className="lower-grid"><div className="feature-panel"><div className="feature-icon"><Gamepad2 size={20}/></div><div><span className="eyebrow">OYUN KURALLARI</span><h3>{is101 ? '101 Okey nasıl oynanır?' : 'Tavla nasıl oynanır?'}</h3><p>{is101 ? 'Oyuncular taşlarını perler hâlinde açar. İlk açılış için toplam en az 101 puan gerekir. Sonrasında masadaki perlere taş işlenebilir; elini bitiren oyuncu eli kazanır.' : 'İki oyuncu 15’er pul ile oynar. Zarların gösterdiği sayılara göre pullar ilerletilir, tüm pullar kendi toplama alanına getirildiğinde toplama başlar. Pullarını ilk toplayan oyuncu kazanır.'}</p></div></div><div className="rank-panel"><div className="rank-head"><div><span className="eyebrow">GELİŞTİRME PLANI</span><h3>Sonraki adımlar</h3></div><Sparkles size={21}/></div><div className="rank-empty"><strong>{is101 ? '101 oyun masası' : 'Tavla oyun masası'}</strong><p>{is101 ? 'Dağıtım, açılış ve ilk işleme kuralları hazır. Tam el akışı, puanlama ve bot stratejisi sırada.' : 'Yerel masa, zarlar, geçerli hamleler, kırık pul ve toplama kuralları geliştiriliyor.'}</p></div></div></section>
    <p className="table-note"><CircleHelp size={14}/> Bu ekran tasarım ve kural ön izlemesidir; henüz oynanabilir oyun motoru değildir.</p>
  </div>
}

export default App
