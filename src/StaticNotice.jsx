import {viewUrl} from './lib/deployment.js';
export default function StaticNotice(){return <main className="static-notice"><h1>Frontend preview</h1><p>The camera and sample wall are available. Submissions and moderation aren’t connected yet.</p><a href={viewUrl('camera')}>Open camera</a><a href={viewUrl('wall')}>View sample wall</a></main>;}
