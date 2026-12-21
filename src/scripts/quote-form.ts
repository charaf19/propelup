export {};

const form = document.querySelector<HTMLFormElement>('[data-inquiry-form]');
const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
const status = form?.querySelector<HTMLElement>('#form-status');

if (form && submit && status) {
  const action = form.getAttribute('action')?.trim();

  function setStatus(state: 'pending' | 'success' | 'error', message: string) {
    if (status) {
      status.dataset.state = state;
      status.textContent = message;
    }
  }

  if (action) {
    submit.disabled = false;
    status.textContent = '';
    delete status.dataset.state;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!action || submit.disabled) return;

    const data = new FormData(form);
    const name = String(data.get('nom') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();

    if (!name || !message) {
      setStatus('error', 'Renseignez votre nom et votre message.');
      form.querySelector<HTMLElement>(name ? '#projet' : '#nom')?.focus();
      return;
    }

    data.set('nom', name);
    data.set('message', message);
    const selections = data.getAll('services');
    if (form.dataset.inquiryForm === 'quote' && !selections.length) {
      setStatus('error', 'Sélectionnez au moins un service pour votre projet.');
      form.querySelector<HTMLInputElement>('input[name="services"]')?.focus();
      return;
    }
    if (selections.length) data.set('services', selections.join(' · '));

    submit.disabled = true;
    setStatus('pending', 'Envoi de votre demande…');

    const failure = 'La réception de votre demande n’a pas pu être confirmée. Réessayez dans quelques instants.';
    try {
      const response = await fetch(action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });

      if (response.status === 429) {
        setStatus('error', 'Trop de demandes ont été envoyées. Patientez quelques instants avant de réessayer.');
        return;
      }

      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        setStatus('error', failure);
        return;
      }

      const result: unknown = await response.json();
      if (!result || typeof result !== 'object') {
        setStatus('error', failure);
        return;
      }

      const accepted = 'ok' in result ? result.ok === true : 'next' in result && typeof result.next === 'string' && result.next.length > 0;
      if (!accepted || 'error' in result || 'errors' in result) {
        setStatus('error', failure);
        return;
      }

      form.reset();
      const requestId = form.querySelector<HTMLInputElement>('[name="request_id"]');
      if (requestId) requestId.value = crypto.randomUUID();
      setStatus('success', 'Merci, votre demande a bien été reçue.');
    } catch {
      setStatus('error', failure);
    } finally {
      submit.disabled = false;
    }
  });
}
