import { view } from '@forge/bridge';
import { dashboardView } from './dashboard.js';
import { h } from './dom.js';
import { jobView } from './job.js';

const root = document.getElementById('app');

async function start() {
  root.replaceChildren(h('p', { class: 'muted' }, 'Loading'));
  try {
    await view.theme.enable();
    const { extension } = await view.getContext();
    await (extension?.issue ? jobView : dashboardView)(root);
  } catch (error) {
    root.replaceChildren(h('p', { class: 'notice', role: 'alert' }, error.message), h('button', { type: 'button', onclick: start }, 'Try again'));
  }
}
start();
