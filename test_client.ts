import { MaimaiClient, DivingFishProvider, UNSET } from 'maimai.js'

async function tryFetch() {
  const client = new MaimaiClient()
  const df = new DivingFishProvider()
  console.log("Fetching songs with curves...");
  
  const songsClient = await client.songs(UNSET, UNSET, df);
  const song = await songsClient.by_id(834); // Pandora Paradoxxx
  console.log("Pandora Paradoxxx Expert fit_diff:", song?.difficulties?.standard[2]?.curve?.fit_level_value);
}

tryFetch().catch(console.error)
