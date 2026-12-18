export default function PrayerEngine({ prayerTheme, setPrayerTheme, selectedTone, setSelectedTone, ministerTones, generatedPrayer, copyText, styles }) {
  return (
    <div>
      <h2>Prayer Brief</h2>
      <p>Prepare a prayer direction for human review. Generated or saved material is not approved copy.</p>
      <div style={{ ...styles.card, borderColor: '#f59e0b' }}>
        <strong>Automatic scheduling is paused.</strong>
        <p>Prayer text requires Scripture context and editorial review before it can be scheduled or published.</p>
      </div>
      <div style={styles.card}>
        <label>Prayer theme</label>
        <input value={prayerTheme} onChange={(e) => setPrayerTheme(e.target.value)} style={styles.search} />
        <label>Tone</label>
        <select value={selectedTone} onChange={(e) => setSelectedTone(e.target.value)} style={styles.search}>
          {(ministerTones || []).map((tone) => <option key={tone} value={tone}>{tone}</option>)}
        </select>
        {generatedPrayer && <div><h3>Existing prayer draft</h3><pre style={{ whiteSpace: 'pre-wrap' }}>{generatedPrayer}</pre><button style={styles.actionButton} onClick={() => copyText(generatedPrayer)}>Copy draft for review</button></div>}
      </div>
    </div>
  )
}
