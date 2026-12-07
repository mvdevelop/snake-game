import React from 'react';
import './footer.css';

/**
 * Hub footer: brand, links, socials, credit.
 */
export const Footer: React.FC = () => {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__inner">
          <div>
            <h3 className="footer__logo">
              RetroArcade<span className="footer__accent"> Hub</span>
            </h3>
            <p className="footer__description">
              Reviva a nostalgia dos clássicos da sala de jogo, direto no navegador.
            </p>
          </div>

          <div>
            <h4 className="footer__heading">Links</h4>
            <div className="footer__links">
              <a href="#games">Jogos</a>
              <a href="#leaderboard">Recorde</a>
            </div>
          </div>

          <div>
            <h4 className="footer__heading">Conecte-se</h4>
            <div className="footer__social">
              <a
                href="https://github.com/mvdevelop"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
              >
                GitHub
              </a>
              <a
                href="https://linkedin.com/in/mvdevelop"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
              >
                LinkedIn
              </a>
              <a
                href="https://instagram.com/mvdevelop"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
              >
                Instagram
              </a>
            </div>
          </div>
        </div>

        <div className="footer__bottom">
          <p>© {year} RetroArcade Hub. Todos os direitos reservados.</p>
          <p>
            Feito com <span aria-hidden="true">♥</span> por MvDev
          </p>
        </div>
      </div>
    </footer>
  );
};
