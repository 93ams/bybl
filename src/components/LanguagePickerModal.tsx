import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from 'react-i18next';

export interface Language {
  /** BCP-47 code, lowercase. e.g. "en", "en-us", "pt-br" */
  code: string;
  flag: string;
  /** English display name */
  name: string;
  /** Native name */
  native: string;
  /** True for regional variants (en-us, pt-br, …) */
  isVariant?: boolean;
}

// ---------------------------------------------------------------------------
// Master language + regional-variant list
// ---------------------------------------------------------------------------
export const LANGUAGES: Language[] = [
  // ── Afrikaans ────────────────────────────────────────────────────────────
  { code: 'af',    flag: '🇿🇦', name: 'Afrikaans',                native: 'Afrikaans' },

  // ── Albanian ─────────────────────────────────────────────────────────────
  { code: 'sq',    flag: '🇦🇱', name: 'Albanian',                 native: 'Shqip' },

  // ── Arabic ───────────────────────────────────────────────────────────────
  { code: 'ar',    flag: '🇸🇦', name: 'Arabic',                   native: 'العربية' },
  { code: 'ar-sa', flag: '🇸🇦', name: 'Arabic (Saudi Arabia)',    native: 'العربية (السعودية)',   isVariant: true },
  { code: 'ar-eg', flag: '🇪🇬', name: 'Arabic (Egypt)',           native: 'العربية (مصر)',         isVariant: true },
  { code: 'ar-ma', flag: '🇲🇦', name: 'Arabic (Morocco)',         native: 'العربية (المغرب)',      isVariant: true },
  { code: 'ar-dz', flag: '🇩🇿', name: 'Arabic (Algeria)',         native: 'العربية (الجزائر)',     isVariant: true },

  // ── Armenian ─────────────────────────────────────────────────────────────
  { code: 'hy',    flag: '🇦🇲', name: 'Armenian',                 native: 'Հայերեն' },

  // ── Azerbaijani ──────────────────────────────────────────────────────────
  { code: 'az',    flag: '🇦🇿', name: 'Azerbaijani',              native: 'Azərbaycan' },

  // ── Belarusian ───────────────────────────────────────────────────────────
  { code: 'be',    flag: '🇧🇾', name: 'Belarusian',               native: 'Беларуская' },

  // ── Bengali ──────────────────────────────────────────────────────────────
  { code: 'bn',    flag: '🇧🇩', name: 'Bengali',                  native: 'বাংলা' },
  { code: 'bn-bd', flag: '🇧🇩', name: 'Bengali (Bangladesh)',     native: 'বাংলা (বাংলাদেশ)',     isVariant: true },
  { code: 'bn-in', flag: '🇮🇳', name: 'Bengali (India)',          native: 'বাংলা (ভারত)',          isVariant: true },

  // ── Bosnian ──────────────────────────────────────────────────────────────
  { code: 'bs',    flag: '🇧🇦', name: 'Bosnian',                  native: 'Bosanski' },

  // ── Bulgarian ────────────────────────────────────────────────────────────
  { code: 'bg',    flag: '🇧🇬', name: 'Bulgarian',                native: 'Български' },

  // ── Catalan ──────────────────────────────────────────────────────────────
  { code: 'ca',    flag: '🇪🇸', name: 'Catalan',                  native: 'Català' },

  // ── Chinese ──────────────────────────────────────────────────────────────
  { code: 'zh',    flag: '🇨🇳', name: 'Chinese',                  native: '中文' },
  { code: 'zh-cn', flag: '🇨🇳', name: 'Chinese (Simplified)',     native: '中文（简体）',           isVariant: true },
  { code: 'zh-tw', flag: '🇹🇼', name: 'Chinese (Traditional)',   native: '中文（繁體）',            isVariant: true },
  { code: 'zh-hk', flag: '🇭🇰', name: 'Chinese (Hong Kong)',      native: '中文（香港）',           isVariant: true },
  { code: 'zh-sg', flag: '🇸🇬', name: 'Chinese (Singapore)',      native: '中文（新加坡）',         isVariant: true },

  // ── Croatian ─────────────────────────────────────────────────────────────
  { code: 'hr',    flag: '🇭🇷', name: 'Croatian',                 native: 'Hrvatski' },

  // ── Czech ────────────────────────────────────────────────────────────────
  { code: 'cs',    flag: '🇨🇿', name: 'Czech',                    native: 'Čeština' },

  // ── Danish ───────────────────────────────────────────────────────────────
  { code: 'da',    flag: '🇩🇰', name: 'Danish',                   native: 'Dansk' },

  // ── Dutch ────────────────────────────────────────────────────────────────
  { code: 'nl',    flag: '🇳🇱', name: 'Dutch',                    native: 'Nederlands' },
  { code: 'nl-nl', flag: '🇳🇱', name: 'Dutch (Netherlands)',      native: 'Nederlands (Nederland)',  isVariant: true },
  { code: 'nl-be', flag: '🇧🇪', name: 'Dutch (Belgium)',          native: 'Nederlands (België)',     isVariant: true },

  // ── English ──────────────────────────────────────────────────────────────
  { code: 'en',    flag: '🇬🇧', name: 'English',                  native: 'English' },
  { code: 'en-us', flag: '🇺🇸', name: 'English (US)',             native: 'English (United States)', isVariant: true },
  { code: 'en-gb', flag: '🇬🇧', name: 'English (UK)',             native: 'English (United Kingdom)',isVariant: true },
  { code: 'en-au', flag: '🇦🇺', name: 'English (Australia)',      native: 'English (Australia)',     isVariant: true },
  { code: 'en-ca', flag: '🇨🇦', name: 'English (Canada)',         native: 'English (Canada)',        isVariant: true },
  { code: 'en-nz', flag: '🇳🇿', name: 'English (New Zealand)',    native: 'English (New Zealand)',   isVariant: true },
  { code: 'en-ie', flag: '🇮🇪', name: 'English (Ireland)',        native: 'English (Ireland)',       isVariant: true },
  { code: 'en-in', flag: '🇮🇳', name: 'English (India)',          native: 'English (India)',         isVariant: true },
  { code: 'en-za', flag: '🇿🇦', name: 'English (South Africa)',   native: 'English (South Africa)',  isVariant: true },

  // ── Estonian ─────────────────────────────────────────────────────────────
  { code: 'et',    flag: '🇪🇪', name: 'Estonian',                 native: 'Eesti' },

  // ── Finnish ──────────────────────────────────────────────────────────────
  { code: 'fi',    flag: '🇫🇮', name: 'Finnish',                  native: 'Suomi' },

  // ── French ───────────────────────────────────────────────────────────────
  { code: 'fr',    flag: '🇫🇷', name: 'French',                   native: 'Français' },
  { code: 'fr-fr', flag: '🇫🇷', name: 'French (France)',          native: 'Français (France)',       isVariant: true },
  { code: 'fr-ca', flag: '🇨🇦', name: 'French (Canada)',          native: 'Français (Canada)',       isVariant: true },
  { code: 'fr-be', flag: '🇧🇪', name: 'French (Belgium)',         native: 'Français (Belgique)',     isVariant: true },
  { code: 'fr-ch', flag: '🇨🇭', name: 'French (Switzerland)',     native: 'Français (Suisse)',       isVariant: true },

  // ── Georgian ─────────────────────────────────────────────────────────────
  { code: 'ka',    flag: '🇬🇪', name: 'Georgian',                 native: 'ქართული' },

  // ── German ───────────────────────────────────────────────────────────────
  { code: 'de',    flag: '🇩🇪', name: 'German',                   native: 'Deutsch' },
  { code: 'de-de', flag: '🇩🇪', name: 'German (Germany)',         native: 'Deutsch (Deutschland)',   isVariant: true },
  { code: 'de-at', flag: '🇦🇹', name: 'German (Austria)',         native: 'Deutsch (Österreich)',    isVariant: true },
  { code: 'de-ch', flag: '🇨🇭', name: 'German (Switzerland)',     native: 'Deutsch (Schweiz)',       isVariant: true },

  // ── Greek ────────────────────────────────────────────────────────────────
  { code: 'el',    flag: '🇬🇷', name: 'Greek',                    native: 'Ελληνικά' },

  // ── Gujarati ─────────────────────────────────────────────────────────────
  { code: 'gu',    flag: '🇮🇳', name: 'Gujarati',                 native: 'ગુજરાતી' },

  // ── Hebrew ───────────────────────────────────────────────────────────────
  { code: 'he',    flag: '🇮🇱', name: 'Hebrew',                   native: 'עברית' },

  // ── Hindi ────────────────────────────────────────────────────────────────
  { code: 'hi',    flag: '🇮🇳', name: 'Hindi',                    native: 'हिन्दी' },

  // ── Hungarian ────────────────────────────────────────────────────────────
  { code: 'hu',    flag: '🇭🇺', name: 'Hungarian',                native: 'Magyar' },

  // ── Icelandic ────────────────────────────────────────────────────────────
  { code: 'is',    flag: '🇮🇸', name: 'Icelandic',               native: 'Íslenska' },

  // ── Indonesian ───────────────────────────────────────────────────────────
  { code: 'id',    flag: '🇮🇩', name: 'Indonesian',               native: 'Bahasa Indonesia' },

  // ── Irish ────────────────────────────────────────────────────────────────
  { code: 'ga',    flag: '🇮🇪', name: 'Irish',                    native: 'Gaeilge' },

  // ── Italian ──────────────────────────────────────────────────────────────
  { code: 'it',    flag: '🇮🇹', name: 'Italian',                  native: 'Italiano' },
  { code: 'it-it', flag: '🇮🇹', name: 'Italian (Italy)',          native: 'Italiano (Italia)',       isVariant: true },
  { code: 'it-ch', flag: '🇨🇭', name: 'Italian (Switzerland)',    native: 'Italiano (Svizzera)',     isVariant: true },

  // ── Japanese ─────────────────────────────────────────────────────────────
  { code: 'ja',    flag: '🇯🇵', name: 'Japanese',                 native: '日本語' },

  // ── Kannada ──────────────────────────────────────────────────────────────
  { code: 'kn',    flag: '🇮🇳', name: 'Kannada',                  native: 'ಕನ್ನಡ' },

  // ── Kazakh ───────────────────────────────────────────────────────────────
  { code: 'kk',    flag: '🇰🇿', name: 'Kazakh',                   native: 'Қазақша' },

  // ── Korean ───────────────────────────────────────────────────────────────
  { code: 'ko',    flag: '🇰🇷', name: 'Korean',                   native: '한국어' },

  // ── Latvian ──────────────────────────────────────────────────────────────
  { code: 'lv',    flag: '🇱🇻', name: 'Latvian',                  native: 'Latviešu' },

  // ── Lithuanian ───────────────────────────────────────────────────────────
  { code: 'lt',    flag: '🇱🇹', name: 'Lithuanian',               native: 'Lietuvių' },

  // ── Macedonian ───────────────────────────────────────────────────────────
  { code: 'mk',    flag: '🇲🇰', name: 'Macedonian',               native: 'Македонски' },

  // ── Malay ────────────────────────────────────────────────────────────────
  { code: 'ms',    flag: '🇲🇾', name: 'Malay',                    native: 'Bahasa Melayu' },
  { code: 'ms-my', flag: '🇲🇾', name: 'Malay (Malaysia)',         native: 'Bahasa Melayu (Malaysia)',isVariant: true },
  { code: 'ms-sg', flag: '🇸🇬', name: 'Malay (Singapore)',        native: 'Bahasa Melayu (Singapura)',isVariant: true },

  // ── Malayalam ────────────────────────────────────────────────────────────
  { code: 'ml',    flag: '🇮🇳', name: 'Malayalam',                native: 'മലയാളം' },

  // ── Maltese ──────────────────────────────────────────────────────────────
  { code: 'mt',    flag: '🇲🇹', name: 'Maltese',                  native: 'Malti' },

  // ── Marathi ──────────────────────────────────────────────────────────────
  { code: 'mr',    flag: '🇮🇳', name: 'Marathi',                  native: 'मराठी' },

  // ── Mongolian ────────────────────────────────────────────────────────────
  { code: 'mn',    flag: '🇲🇳', name: 'Mongolian',                native: 'Монгол' },

  // ── Nepali ───────────────────────────────────────────────────────────────
  { code: 'ne',    flag: '🇳🇵', name: 'Nepali',                   native: 'नेपाली' },

  // ── Norwegian ────────────────────────────────────────────────────────────
  { code: 'no',    flag: '🇳🇴', name: 'Norwegian',                native: 'Norsk' },
  { code: 'nb',    flag: '🇳🇴', name: 'Norwegian Bokmål',         native: 'Norsk Bokmål',            isVariant: true },
  { code: 'nn',    flag: '🇳🇴', name: 'Norwegian Nynorsk',        native: 'Norsk Nynorsk',           isVariant: true },

  // ── Persian ──────────────────────────────────────────────────────────────
  { code: 'fa',    flag: '🇮🇷', name: 'Persian',                  native: 'فارسی' },

  // ── Polish ───────────────────────────────────────────────────────────────
  { code: 'pl',    flag: '🇵🇱', name: 'Polish',                   native: 'Polski' },

  // ── Portuguese ───────────────────────────────────────────────────────────
  { code: 'pt',    flag: '🇵🇹', name: 'Portuguese',               native: 'Português' },
  { code: 'pt-pt', flag: '🇵🇹', name: 'Portuguese (Portugal)',    native: 'Português (Portugal)',    isVariant: true },
  { code: 'pt-br', flag: '🇧🇷', name: 'Portuguese (Brazil)',      native: 'Português (Brasil)',      isVariant: true },
  { code: 'pt-ao', flag: '🇦🇴', name: 'Portuguese (Angola)',      native: 'Português (Angola)',      isVariant: true },

  // ── Punjabi ──────────────────────────────────────────────────────────────
  { code: 'pa',    flag: '🇮🇳', name: 'Punjabi',                  native: 'ਪੰਜਾਬੀ' },

  // ── Romanian ─────────────────────────────────────────────────────────────
  { code: 'ro',    flag: '🇷🇴', name: 'Romanian',                 native: 'Română' },

  // ── Russian ──────────────────────────────────────────────────────────────
  { code: 'ru',    flag: '🇷🇺', name: 'Russian',                  native: 'Русский' },

  // ── Serbian ──────────────────────────────────────────────────────────────
  { code: 'sr',       flag: '🇷🇸', name: 'Serbian',               native: 'Српски' },
  { code: 'sr-cyrl',  flag: '🇷🇸', name: 'Serbian (Cyrillic)',    native: 'Српски (ћирилица)',       isVariant: true },
  { code: 'sr-latn',  flag: '🇷🇸', name: 'Serbian (Latin)',       native: 'Srpski (latinica)',       isVariant: true },

  // ── Slovak ───────────────────────────────────────────────────────────────
  { code: 'sk',    flag: '🇸🇰', name: 'Slovak',                   native: 'Slovenčina' },

  // ── Slovenian ────────────────────────────────────────────────────────────
  { code: 'sl',    flag: '🇸🇮', name: 'Slovenian',                native: 'Slovenščina' },

  // ── Spanish ──────────────────────────────────────────────────────────────
  { code: 'es',    flag: '🇪🇸', name: 'Spanish',                  native: 'Español' },
  { code: 'es-es', flag: '🇪🇸', name: 'Spanish (Spain)',          native: 'Español (España)',        isVariant: true },
  { code: 'es-mx', flag: '🇲🇽', name: 'Spanish (Mexico)',         native: 'Español (México)',        isVariant: true },
  { code: 'es-ar', flag: '🇦🇷', name: 'Spanish (Argentina)',      native: 'Español (Argentina)',     isVariant: true },
  { code: 'es-co', flag: '🇨🇴', name: 'Spanish (Colombia)',       native: 'Español (Colombia)',      isVariant: true },
  { code: 'es-cl', flag: '🇨🇱', name: 'Spanish (Chile)',          native: 'Español (Chile)',         isVariant: true },
  { code: 'es-us', flag: '🇺🇸', name: 'Spanish (US)',             native: 'Español (Estados Unidos)',isVariant: true },

  // ── Swahili ──────────────────────────────────────────────────────────────
  { code: 'sw',    flag: '🇰🇪', name: 'Swahili',                  native: 'Kiswahili' },

  // ── Swedish ──────────────────────────────────────────────────────────────
  { code: 'sv',    flag: '🇸🇪', name: 'Swedish',                  native: 'Svenska' },
  { code: 'sv-se', flag: '🇸🇪', name: 'Swedish (Sweden)',         native: 'Svenska (Sverige)',       isVariant: true },
  { code: 'sv-fi', flag: '🇫🇮', name: 'Swedish (Finland)',        native: 'Svenska (Finland)',       isVariant: true },

  // ── Tagalog ──────────────────────────────────────────────────────────────
  { code: 'tl',    flag: '🇵🇭', name: 'Tagalog',                  native: 'Filipino' },

  // ── Tamil ────────────────────────────────────────────────────────────────
  { code: 'ta',    flag: '🇮🇳', name: 'Tamil',                    native: 'தமிழ்' },

  // ── Telugu ───────────────────────────────────────────────────────────────
  { code: 'te',    flag: '🇮🇳', name: 'Telugu',                   native: 'తెలుగు' },

  // ── Thai ─────────────────────────────────────────────────────────────────
  { code: 'th',    flag: '🇹🇭', name: 'Thai',                     native: 'ภาษาไทย' },

  // ── Turkish ──────────────────────────────────────────────────────────────
  { code: 'tr',    flag: '🇹🇷', name: 'Turkish',                  native: 'Türkçe' },

  // ── Ukrainian ────────────────────────────────────────────────────────────
  { code: 'uk',    flag: '🇺🇦', name: 'Ukrainian',                native: 'Українська' },

  // ── Urdu ─────────────────────────────────────────────────────────────────
  { code: 'ur',    flag: '🇵🇰', name: 'Urdu',                     native: 'اردو' },
  { code: 'ur-pk', flag: '🇵🇰', name: 'Urdu (Pakistan)',          native: 'اردو (پاکستان)',          isVariant: true },
  { code: 'ur-in', flag: '🇮🇳', name: 'Urdu (India)',             native: 'اردو (بھارت)',            isVariant: true },

  // ── Uzbek ────────────────────────────────────────────────────────────────
  { code: 'uz',    flag: '🇺🇿', name: 'Uzbek',                    native: "O'zbek" },

  // ── Vietnamese ───────────────────────────────────────────────────────────
  { code: 'vi',    flag: '🇻🇳', name: 'Vietnamese',               native: 'Tiếng Việt' },

  // ── Welsh ────────────────────────────────────────────────────────────────
  { code: 'cy',    flag: '🇬🇧', name: 'Welsh',                    native: 'Cymraeg' },

  // ── Yiddish ──────────────────────────────────────────────────────────────
  { code: 'yi',    flag: '🇮🇱', name: 'Yiddish',                  native: 'ייִדיש' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Lookup a Language entry by BCP-47 code.
 * Falls back from full tag ("en-us") → base tag ("en") when no exact match.
 */
export function getLanguageByCode(code: string): Language | undefined {
  if (!code) return undefined;
  const lower = code.toLowerCase().replace('_', '-');
  // Exact match first
  const exact = LANGUAGES.find((l) => l.code === lower);
  if (exact) return exact;
  // Fallback: strip region subtag and try base language
  const base = lower.split('-')[0];
  return LANGUAGES.find((l) => l.code === base);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  visible: boolean;
  selectedCode?: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

export default function LanguagePickerModal({ visible, selectedCode, onSelect, onClose }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) =>
        l.code.includes(q) ||
        l.name.toLowerCase().includes(q) ||
        l.native.toLowerCase().includes(q)
    );
  }, [search]);

  const handleSelect = (code: string) => {
    onSelect(code);
    setSearch('');
    onClose();
  };

  const handleClear = () => {
    onSelect('');
    setSearch('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.spacer} />
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          {/* Drag handle */}
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>🌐 {t('settings.language')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={[styles.closeBtnText, { color: colors.textSecondary }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Search bar */}
          <View style={[styles.searchBar, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder={t('common.search')}
              placeholderTextColor={colors.textSecondary}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Text style={{ color: colors.textSecondary, fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Clear selection */}
          {selectedCode ? (
            <TouchableOpacity
              style={[styles.clearRow, { borderBottomColor: colors.border }]}
              onPress={handleClear}
            >
              <Text style={{ color: '#ef4444', fontWeight: '600', fontSize: 14 }}>
                ✕  {t('common.remove')}
              </Text>
            </TouchableOpacity>
          ) : null}

          {/* Language list */}
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.code}
            style={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item.code === selectedCode?.toLowerCase();
              const isVariant = !!item.isVariant;
              return (
                <TouchableOpacity
                  style={[
                    styles.row,
                    isVariant && styles.variantRow,
                    { borderBottomColor: colors.border },
                    isSelected && { backgroundColor: colors.primaryLight },
                  ]}
                  onPress={() => handleSelect(item.code)}
                  activeOpacity={0.7}
                >
                  {/* Indent indicator for variants */}
                  {isVariant && (
                    <View style={[styles.variantLine, { backgroundColor: colors.border }]} />
                  )}
                  <Text style={[styles.flag, isVariant && styles.variantFlag]}>{item.flag}</Text>
                  <View style={styles.rowText}>
                    <Text style={[
                      styles.langName,
                      { color: colors.text },
                      isVariant && { fontSize: 13, fontWeight: '500' },
                    ]}>
                      {item.name}
                    </Text>
                    <Text style={[styles.langNative, { color: colors.textSecondary }]}>
                      {item.native}
                    </Text>
                  </View>
                  <View style={[
                    styles.codeBadge,
                    { backgroundColor: isSelected ? colors.primary : colors.inputBg },
                  ]}>
                    <Text style={{
                      color: isSelected ? '#fff' : colors.textSecondary,
                      fontWeight: '700',
                      fontSize: 10,
                      letterSpacing: 0.3,
                    }}>
                      {item.code.toUpperCase()}
                    </Text>
                  </View>
                  {isSelected && (
                    <Text style={{ color: colors.primary, fontWeight: '900', marginLeft: 6, fontSize: 16 }}>✓</Text>
                  )}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                No languages match "{search}"
              </Text>
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  spacer: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
    height: '85%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '600',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  searchIcon: {
    fontSize: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  clearRow: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  variantRow: {
    paddingVertical: 9,
    paddingLeft: 16,
  },
  variantLine: {
    width: 2,
    height: '60%',
    borderRadius: 1,
    marginRight: 4,
  },
  flag: {
    fontSize: 26,
    width: 36,
    textAlign: 'center',
  },
  variantFlag: {
    fontSize: 20,
    width: 28,
  },
  rowText: {
    flex: 1,
  },
  langName: {
    fontSize: 15,
    fontWeight: '600',
  },
  langNative: {
    fontSize: 12,
    marginTop: 1,
  },
  codeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    minWidth: 32,
    alignItems: 'center',
  },
  empty: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 14,
  },
});
