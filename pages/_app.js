import Image from 'next/image'
import '@/styles/globals.css'

export default function App({ Component, pageProps }) {
  return (
    <>
      <header className="brand-header">
        <Image
          src="/logo.png"
          alt="K Beauty House Premium"
          width={216}
          height={108}
          unoptimized
        />
        {pageProps.staffSignedIn && (
          <form method="post" action="/api/staff/logout" className="staff-logout">
            <button type="submit" className="brand-action">Sign out</button>
          </form>
        )}
      </header>
      <Component {...pageProps} />
    </>
  )
}
