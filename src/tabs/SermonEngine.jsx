export default function SermonEngine({ sermonTitle, setSermonTitle, sermonMinister, setSermonMinister, sermonNotes, setSermonNotes, styles }) {
  return (
    <div>
      <h2>Sermon Source Workspace</h2>
      <p>Capture one source message for research and human-led script development.</p>
      <div style={{ ...styles.card, borderColor: '#f59e0b' }}>
        <strong>Draft assistance is not connected.</strong>
        <p>Legacy bulk generators are paused. These notes are source material only; they are not finished copy, theologically reviewed, or scheduled.</p>
      </div>
      <div style={styles.card}>
        <label>Message title</label>
        <input type="text" value={sermonTitle} onChange={(e) => setSermonTitle(e.target.value)} placeholder="Message title" style={styles.search} />
        <label>Speaker</label>
        <input type="text" value={sermonMinister} onChange={(e) => setSermonMinister(e.target.value)} placeholder="Speaker name" style={styles.search} />
        <label>Source notes / transcript</label>
        <textarea value={sermonNotes} onChange={(e) => setSermonNotes(e.target.value)} placeholder="Paste notes and record the source reference" style={styles.textarea} />
        <button style={styles.actionButton} onClick={() => { setSermonTitle(''); setSermonMinister(''); setSermonNotes('') }}>Clear source form</button>
      </div>
    </div>
  )
}
