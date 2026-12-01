// React
import { useEffect } from 'react'

/** Sets the document title, so each screen is named in the tab and announced on navigation. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · WAWA`
  }, [title])
}
