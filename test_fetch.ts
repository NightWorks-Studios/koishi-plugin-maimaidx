async function fetchRaw() {
  const resp = await fetch("https://www.diving-fish.com/api/maimaidxprober/query/player", {
      method: 'POST',
      headers: { "Content-Type": "application/json", "developer-token": 'mX0rw9l5qBivy78WnkNJ6KAQOdEtG4PR' },
      body: JSON.stringify({ b50: true, username: 'YunaAyase' }) // or try qq: 3356028631
  });
  const data = await resp.json();
  console.log("Raw API first b35 chart (username YunaAyase):", data.charts.sd[0]);
}
fetchRaw().catch(console.error)
