import {getCoreApi} from '../core/core-api.mjs';

/** Primary encounter pages are ordinary windows, not transient DialogV2 popups. */
export class EncounterPageApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {classes: ['ml-window', 'ml-encounters-module'], tag: 'section', window: {resizable: true, minimizable: true}};

  constructor(config, resolve) {
    super(config);
    this.page = config;
    this.resolvePage = resolve;
  }

  async _renderHTML() {
    const form = document.createElement('form');
    form.className = 'ml-app ml-app-shell standard-form';
    form.id = `${this.id}-form`;
    // Clone as DialogV2 did: callers initialize the rendered controls below.
    form.innerHTML = this.page.content.innerHTML;
    const footer = document.createElement('footer');
    footer.className = 'ml-form-footer form-footer';
    for (const choice of this.page.buttons) {
      const button = document.createElement('button');
      button.type = 'submit';
      button.dataset.action = choice.action;
      button.setAttribute('form', form.id);
      if (choice.icon) {
        const icon = document.createElement('i');
        icon.className = choice.icon;
        button.append(icon);
      }
      button.append(document.createTextNode(game.i18n.localize(choice.label)));
      if (choice.default) button.autofocus = true;
      footer.append(button);
    }
    form.append(footer);
    form.addEventListener('submit', event => {
      event.preventDefault();
      void this.submitPage(event).catch(error => ui.notifications.error(error.message));
    });
    return form;
  }

  _replaceHTML(result, content) { content.replaceChildren(result); }

  async _onRender(context, options) {
    await super._onRender(context, options);
    getCoreApi().ui.applyPageLayout(this);
  }

  async submitPage(event) {
    if (this.submitting) return;
    const choice = this.page.buttons.find(button => button.action === event.submitter?.dataset.action)
      ?? this.page.buttons.find(button => button.default);
    if (!choice) return;
    this.submitting = true;
    try {
      const result = (await choice.callback?.(event, event.submitter, this)) ?? choice.action;
      await this.page.submit?.(result, this);
      this.resolvePage(result);
      await this.close({submitted: true});
    } finally { this.submitting = false; }
  }

  async close(options) {
    await super.close(options);
    this.resolvePage(null);
  }

  static wait(config) {
    return new Promise((resolve, reject) => {
      const app = new this(config, resolve);
      app.render({force: true}).catch(reject);
    });
  }
}
