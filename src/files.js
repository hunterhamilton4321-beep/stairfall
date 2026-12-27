// Where a game file lives. The fingerprint changes with the file, so updates are always fetched and everything else stays cached.
const prints = __PRINTS__;
export const file = (name) => { if (!prints[name]) throw new Error(`missing file ${name}`); return `${import.meta.env.BASE_URL}assets/${name}?v=${prints[name]}`; };
