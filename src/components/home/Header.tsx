'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import SignInModal from "./SignIn";
import { Button } from "antd";

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
  }
}


interface HeaderProps {
  theme?: 'light' | 'dark';
  onBookDemoClick?: () => void;
}

export default function Header({ theme = 'light', onBookDemoClick }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [navVisible, setNavVisible] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleNav = () => setNavVisible(!navVisible);
  const closeNav = () => setNavVisible(false);

  const isDark = theme === 'dark' && !scrolled;

  const handleBookDemoClick = (e?: React.MouseEvent<HTMLAnchorElement>) => {
    // Fire Google Ads conversion tag
    if (typeof window !== "undefined" && typeof window.gtag !== "undefined") {
      window.gtag('event', 'conversion', {
        send_to: 'AW-17688003710/AbCdEfGhIjKLMn',
      });
    }
    if (onBookDemoClick) {
      e?.preventDefault();
      onBookDemoClick();
    }
  };

  const handleContactNavClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    closeNav();
    if (onBookDemoClick) {
      e.preventDefault();
      onBookDemoClick();
    }
  };

  return (
    <>
      <header className={`site-header ${theme === 'dark' ? 'theme-dark' : ''} ${scrolled ? 'scrolled' : ''}`}>
        <div className="container header-container">
          <Link href="/" className="logo" aria-label="Nobstacle homepage">
            {isDark ? (
              <Image src="/Logo_Dark.svg" alt="Nobstacle Logo" width={150} height={36} priority />
            ) : (
              <Image src="/Logo_Light.png" alt="Nobstacle Logo" width={150} height={36} priority />
            )}
          </Link>

          <nav className="main-nav" data-visible={navVisible}>
            <ul>
              <li className="nav-dropdown">
                <a href="/#product-tour">Products</a>
                <div className="nav-dropdown-content">
                  <div className="dropdown-links">
                    <Link href="/whatsapp" onClick={closeNav}>Whatsapp API</Link>
                    <a href="/#product-tour" onClick={closeNav}>Upselling</a>
                    <a href="/#product-tour" onClick={closeNav}>Display</a>
                    <a href="/#product-tour" onClick={closeNav}>Forms</a>
                  </div>
                  <div className="dropdown-image">
                    <Image src="/PunkyHotel.png" alt="Hotel Lobby" fill style={{ objectFit: 'cover' }} />
                    <span>See Interactive Product Demo</span>
                  </div>
                </div>
              </li>
              <li><a href="/#features" onClick={closeNav}>Features</a></li>
              <li><a href="/blog" onClick={closeNav}>Blog</a></li>
              <li><a href="/#faq" onClick={closeNav}>FAQ</a></li>

              <li><a href="/#contact" onClick={handleContactNavClick}>Contact</a></li>

              {/* Mobile-only */}
              <li className="mobile-only">
                <Button
                  className="signin-link-mobile"
                  onClick={() => { setSignInOpen(true); closeNav(); }}
                >
                  Sign In
                </Button>
              </li>
              <li className="mobile-only">
                <a
                  href="/#contact"
                  className="cta-button-mobile"
                  onClick={(e) => {
                    handleBookDemoClick(e);
                    closeNav();
                  }}
                >
                  Book a Demo
                </a>
              </li>
            </ul>
          </nav>

          <div className="nav-actions">
            <Button className="signin-link" onClick={() => setSignInOpen(true)}>Sign In</Button>
            <a
              href="/#contact"
              className="cta-button-header"
              onClick={handleBookDemoClick}
            >
              Book a Demo
            </a>

            <button
              className="mobile-nav-toggle"
              aria-controls="main-nav"
              aria-expanded={navVisible}
              onClick={toggleNav}
            >
              <span className="sr-only">Menu</span>
              <ion-icon name={navVisible ? 'close-outline' : 'menu-outline'}></ion-icon>
            </button>
          </div>
        </div>
      </header>

      <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} />
    </>
  );
}
