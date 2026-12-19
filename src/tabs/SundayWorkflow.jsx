export default function SundayWorkflow({ setActiveTab, styles }) {
  return (
    <div>
      <h2>Editorial Planning</h2>
      <p>Build a small, reviewed calendar around source messages and audience needs.</p>
      <div style={{ ...styles.card, borderColor: '#f59e0b' }}>
        <h3>Bulk sermon scheduling paused</h3>
        <p>The former workflow could create 175 scheduled entries from sermon notes alone. That did not represent approved scripts or confirmed platform posts. New content should move through a brief, draft, human review, approval, and explicit scheduling before publication.</p>
        <p>Coverage counts are operational signals only; they do not measure editorial readiness or ministry impact.</p>
        <button style={styles.actionButton} onClick={() => setActiveTab('weekly')}>Open source message briefs</button>
        <button style={styles.actionButton} onClick={() => setActiveTab('queue')}>Review existing queue</button>
      </div>
    </div>
  )
}
