// Run with the path to the supplied Skill Orbit project (with its dependencies installed).
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.argv[2]) throw Error('Pass the Skill Orbit project directory.');
const source = resolve(process.argv[2]);
const requireSource = createRequire(resolve(source, 'package.json'));
const esbuild = requireSource('esbuild');
await esbuild.build({
  absWorkingDir: source, entryPoints:['src/main.jsx'],
  outfile:fileURLToPath(new URL('curriculum.js', import.meta.url)), bundle:true,
  minify:true, format:'iife', target:'es2020', jsx:'automatic', legalComments:'eof',
  define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'student-profile-storage', setup(build) {
    build.onLoad({filter:/[\\/](App|LeetCodeLink)\.jsx$/}, async ({path}) => {
      const component = await readFile(path,'utf8');
      // The original keys remain valid for guest work. Each connected profile gets its own checks and LeetCode link.
      const sourceText = component.replace(/const KEY='(skill-orbit-[^']+)'/, "const KEY='$1' + window.orbitStorageSuffix");
      // Keep the 3D canvas opt-in on touchscreens and for reduced-motion users.
      const responsive = sourceText.replace('stops={stops} initiallyOpen', 'stops={stops} initiallyOpen={matchMedia("(min-width:800px) and (pointer:fine) and (prefers-reduced-motion:no-preference)").matches}');
      return {contents:responsive, loader:'jsx', resolveDir:dirname(path)};
    });
  }}]
});
