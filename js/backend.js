import { DEMO } from './common.js';

export const backend = await import(DEMO ? './backend-demo.js' : './backend-firebase.js');
