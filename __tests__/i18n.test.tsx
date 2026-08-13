import '../src/i18n/i18n';
import i18n, { supportedLanguages, changeAppLanguage } from '../src/i18n/i18n';

describe('i18n Internationalization Module', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('should have 5 supported languages defined', () => {
    expect(supportedLanguages.length).toBe(5);
    const codes = supportedLanguages.map((l) => l.code);
    expect(codes).toContain('en');
    expect(codes).toContain('pt');
    expect(codes).toContain('fr');
    expect(codes).toContain('de');
    expect(codes).toContain('es');
  });

  it('should translate keys correctly in English by default', () => {
    expect(i18n.t('home.title')).toBe('Bukz');
    expect(i18n.t('home.noBooksFound')).toBe('No Books Found');
    expect(i18n.t('settings.title')).toBe('Settings & Tools');
    expect(i18n.t('bookDetail.available')).toBe('AVAILABLE');
  });

  it('should translate keys correctly in Portuguese', async () => {
    await changeAppLanguage('pt');
    expect(i18n.t('home.noBooksFound')).toBe('Nenhum Livro Encontrado');
    expect(i18n.t('settings.title')).toBe('Configurações e Ferramentas');
    expect(i18n.t('bookDetail.available')).toBe('DISPONÍVEL');
  });

  it('should translate keys correctly in French', async () => {
    await changeAppLanguage('fr');
    expect(i18n.t('home.noBooksFound')).toBe('Aucun Livre Trouvé');
    expect(i18n.t('settings.title')).toBe('Paramètres et Outils');
    expect(i18n.t('bookDetail.available')).toBe('DISPONIBLE');
  });

  it('should translate keys correctly in German', async () => {
    await changeAppLanguage('de');
    expect(i18n.t('home.noBooksFound')).toBe('Keine Bücher gefunden');
    expect(i18n.t('settings.title')).toBe('Einstellungen & Werkzeuge');
    expect(i18n.t('bookDetail.available')).toBe('VERFÜGBAR');
  });

  it('should translate keys correctly in Spanish', async () => {
    await changeAppLanguage('es');
    expect(i18n.t('home.noBooksFound')).toBe('No se Encontraron Libros');
    expect(i18n.t('settings.title')).toBe('Ajustes y Herramientas');
    expect(i18n.t('bookDetail.available')).toBe('DISPONIBLE');
  });
});
