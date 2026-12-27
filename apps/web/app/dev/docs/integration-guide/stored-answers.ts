const storageKey = 'integration-guide';

/** Get the stored answers as query string */
export function getStoredAnswers(): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    // the browser can block access to the storage
    return null;
  }
}

/** Store the answers, or delete them if there are none */
export function storeAnswers(search: URLSearchParams | undefined): void {
  try {
    if(search) {
      localStorage.setItem(storageKey, search.toString());
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // the answers are still in the URL
  }
}
