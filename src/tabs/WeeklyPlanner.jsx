export default function WeeklyPlanner({ weeklySermons, weeklySermonsFilled, updateWeeklySermon, styles }) {
  return (
    <div>
      <h2>Weekly Sermon Briefs</h2>
      <p>Capture source messages for editorial consideration. Saving notes here does not create finished copy or schedule a post.</p>
      <div style={{ ...styles.card, borderColor: '#f59e0b' }}>
        <strong>Editorial review required</strong>
        <p style={{ marginBottom: 0 }}>Bulk generation and automatic scheduling are paused. Prepare one source message at a time, then use the research and production workspaces for a reviewed package.</p>
      </div>
      {weeklySermons.map((sermon, index) => (
        <div key={index} style={styles.card}>
          <h3>Source message {index + 1}</h3>
          <label>Message title</label>
          <input type="text" value={sermon.title} onChange={(e) => updateWeeklySermon(index, 'title', e.target.value)} placeholder="Message title" style={styles.search} />
          <label>Speaker</label>
          <input type="text" value={sermon.minister} onChange={(e) => updateWeeklySermon(index, 'minister', e.target.value)} placeholder="Speaker name" style={styles.search} />
          <label>Notes / transcript</label>
          <textarea value={sermon.notes} onChange={(e) => updateWeeklySermon(index, 'notes', e.target.value)} placeholder="Paste source notes and include a link or reference where available" style={styles.textarea} />
          <p style={{ color: '#fbbf24' }}>Status: source notes only · not approved · not scheduled</p>
        </div>
      ))}
      <div style={styles.card}><strong>Messages captured:</strong> {weeklySermonsFilled}</div>
    </div>
  )
}
