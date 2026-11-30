import {edgeSession} from './edge-session.mjs';
try{await edgeSession.attach();await edgeSession.close()}catch{}finally{edgeSession.disconnect()}
