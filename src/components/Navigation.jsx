import './Navigation.css'

const groups = [
  {
    title: 'Core',
    tabs: [
      { id: 'dashboard', label: 'Dashboard', icon: 'DB' },
      { id: 'daily-command', label: 'Daily Command', icon: 'DC' },
      { id: 'launch-readiness', label: 'Launch Readiness', icon: 'LR' },
      { id: 'launch-week-starter', label: 'Launch Week Starter', icon: 'LW' },
      { id: 'queue', label: 'Posting Queue', icon: 'QU' },
      { id: 'publishing', label: 'Publishing Engine', icon: 'PB' },
      { id: 'platform-readiness', label: 'Platform Readiness', icon: 'PL' },
      { id: 'posting-plan', label: 'Posting Plan', icon: 'PP' },
      { id: 'music-planner', label: 'Music Planner', icon: 'MU' },
      { id: 'quotes-planner', label: 'Quotes Planner', icon: 'QT' },
      { id: 'weekly-theme', label: 'Weekly Theme', icon: 'WT' },
      { id: 'weekly-calendar', label: 'Weekly Calendar', icon: 'WC' },
      { id: 'repurposing-engine', label: 'Repurposing Engine', icon: 'RE' },
      { id: 'production-sprint', label: 'Production Sprint', icon: 'PS' },
      { id: 'stats-follow-up', label: 'Stats Follow-Up', icon: 'SF' },
      { id: 'content-calendar', label: 'Content Calendar', icon: 'CA' },
      { id: 'content-research', label: 'Content Research', icon: 'CR' },
      { id: 'ai-workflows', label: 'Editorial AI Workflows', icon: 'AI' },
    ],
  },
  {
    title: 'Planning',
    tabs: [
      { id: 'sunday-workflow', label: 'Sunday Workflow', icon: 'SU' },
      { id: 'weekly', label: 'Weekly Planner', icon: 'WK' },
      { id: 'planner', label: 'Daily Planner', icon: 'DA' },
      { id: 'youtube-sermons', label: 'YouTube Sermons', icon: 'YT' },
      { id: 'campaign-planner', label: 'Campaign Planner', icon: 'CP' },
    ],
  },
  {
    title: 'Engines',
    tabs: [
      { id: 'prayer', label: 'Prayer Engine', icon: 'PR' },
      { id: 'sermon', label: 'Sermon Engine', icon: 'SE' },
      { id: 'birthdays', label: 'Birthday Campaigns', icon: 'BD' },
    ],
  },
  {
    title: 'Management',
    tabs: [
      { id: 'ministers', label: 'Ministers Catalog', icon: 'MN' },
      { id: 'minister-updates', label: 'Minister Updates', icon: 'UP' },
      { id: 'social-accounts', label: 'Social Accounts', icon: 'AC' },
      { id: 'media-library', label: 'Media Library', icon: 'ML' },
      { id: 'asset-library', label: 'Asset Library', icon: 'AL' },
    ],
  },
  {
    title: 'Book Journey',
    tabs: [
      { id: 'book-journey', label: 'Book Library', icon: 'BJ' },
    ],
  },
  {
    title: 'Growth',
    tabs: [
      { id: 'analytics', label: 'Analytics', icon: 'AN' },
      { id: 'growth-tracker', label: 'Growth Tracker', icon: 'GT' },
      { id: 'monetization', label: 'Monetization', icon: 'MO' },
    ],
  },
]

export default function Navigation({ activeTab, setActiveTab, styles }) {
  return (
    <nav className="yfg-navigation" style={styles.navShell} aria-label="Workspace navigation">
      <label className="yfg-navigation-mobile-label" htmlFor="yfg-navigation-mobile">Go to section</label>
      <select
        id="yfg-navigation-mobile"
        className="yfg-navigation-mobile"
        value={activeTab}
        onChange={(event) => setActiveTab(event.target.value)}
        aria-label="Go to workspace section"
      >
        {groups.map((group) => (
          <optgroup key={group.title} label={group.title}>
            {group.tabs.map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          </optgroup>
        ))}
      </select>
      <div className="yfg-navigation-desktop">
        {groups.map((group) => (
          <section key={group.title} style={styles.navSection}>
            <h3 style={styles.navSectionTitle}>{group.title}</h3>
            <div style={styles.navGrid}>
              {group.tabs.map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={
                      isActive
                        ? { ...styles.navButton, ...styles.activeNavButton }
                        : styles.navButton
                    }
                  >
                    <span style={styles.navIcon}>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </nav>
  )
}
