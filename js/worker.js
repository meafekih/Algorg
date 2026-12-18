/* AlgoStudio V11 — worker.js : تنفيذ البرنامج في خيط مستقل حتى لا تتجمد الصفحة */
importScripts('lang.js', 'parser.js', 'engine.js');
const session = self.AS.Engine.createSession(m => self.postMessage(m));
self.onmessage = e => session.handle(e.data);
self.postMessage({ type: 'hello' });
