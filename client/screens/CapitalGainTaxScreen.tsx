import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Platform,
  Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as MailComposer from 'expo-mail-composer';
import { WebView } from 'react-native-webview';
import { Spacing, BorderRadius } from '@/constants/theme';

const GOLDEN_COLOR = '#E5A525';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { useFamily } from '@/contexts/FamilyContext';
import { getApiUrl } from '@/lib/query-client';

const generateFYOptions = (): string[] => {
  const options: string[] = [];
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();
  const startFY = currentMonth >= 3 ? currentYear : currentYear - 1;

  for (let i = 0; i < 10; i++) {
    const fy = startFY - i;
    options.push(`${fy}-${(fy + 1).toString().slice(-2)}`);
  }
  return options;
};

export default function CapitalGainTaxScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, members } = useFamily();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [selectedFY, setSelectedFY] = useState(generateFYOptions()[0]);
  const [showFYPicker, setShowFYPicker] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const fyOptions = useMemo(() => generateFYOptions(), []);

  const effectiveInvid = useMemo(() => {
    if (selectedMemberId === 0 || selectedMemberId === "0") return null;
    if (selectedMemberId !== null && selectedMemberId !== undefined) return String(selectedMemberId);
    if (user?.invid) return String(user.invid);
    return null;
  }, [selectedMemberId, user?.invid]);

  const isAllMembers = selectedMemberId === 0 || selectedMemberId === "0";

  const generatePdf = useCallback(async () => {
    if (!user || !effectiveInvid) return;

    setIsGenerating(true);
    setError(null);
    setPdfUrl(null);
    setShowPreview(false);

    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        invid: effectiveInvid,
        fy: selectedFY,
      });
      const url = new URL(`/api/capital-gains-pdf?${params}`, getApiUrl());
      const response = await fetch(url.toString());
      const data = await response.json();

      if (data.success && data.pdfUrl) {
        setPdfUrl(data.pdfUrl);
      } else {
        setError(data.message || 'Failed to generate report');
      }
    } catch (err) {
      setError('Unable to generate report. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  }, [user, effectiveInvid, selectedFY]);

  const handleDownload = useCallback(async () => {
    if (!pdfUrl) return;

    if (Platform.OS === 'web') {
      Linking.openURL(pdfUrl);
      return;
    }

    setIsDownloading(true);
    try {
      const fileName = `Capital_Gain_Tax_FY${selectedFY}.pdf`;
      const fileUri = `${FileSystem.documentDirectory}${fileName}`;
      const downloadResult = await FileSystem.downloadAsync(pdfUrl, fileUri);

      if (downloadResult.status === 200) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/pdf',
            dialogTitle: 'Save Tax Report',
          });
        }
      } else {
        setError('Download failed. Please try again.');
      }
    } catch (err) {
      setError('Download failed. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  }, [pdfUrl, selectedFY]);

  const investorName = useMemo(() => {
    if (selectedMemberId && selectedMemberId !== user?.invid) {
      const member = members.find((m) => m.invid === selectedMemberId);
      return member?.invname || '';
    }
    return user?.invname || '';
  }, [user, selectedMemberId, members]);

  const userEmail = useMemo(() => {
    if (selectedMemberId && selectedMemberId !== user?.invid) {
      const member = members.find((m) => m.invid === selectedMemberId);
      return member?.invemail || user?.usr || '';
    }
    return user?.usr || '';
  }, [user, selectedMemberId, members]);

  const clientMobile = useMemo(() => {
    if (selectedMemberId && selectedMemberId !== user?.invid) {
      const member = members.find((m) => m.invid === selectedMemberId);
      return member?.invmob || '';
    }
    return user?.invmobile || '';
  }, [user, selectedMemberId, members]);

  const handleShare = useCallback(async (method: 'email' | 'whatsapp') => {
    if (!pdfUrl) return;

    const name = investorName || 'Investor';
    const fyLabel = `FY ${selectedFY}`;
    const subject = `Capital Gain Tax Report - ${fyLabel}`;

    const body = `Dear ${name},\n\nPlease find the PDF link for your Tax Report for ${fyLabel}.\n\n${pdfUrl}\n\nYou can download, share or print this report to be used in your Tax Filing.\n\nPlease let me know in case you need any clarifications related to this report.\n\nWarm Regards,\nSajal Garg\ndurgafinplan@gmail.com | 9560420999\n\nDisclaimer: This report is generated for information and tax computation purposes only. It is not legal or tax advice. We disclaim liability for errors or omissions. Investors are advised to verify the data against their own records (bank statements/contract notes) before filing Income Tax Returns (ITR). Tax rates (LTCG/STCG) and rules are subject to change by the government (e.g., Budget 2024 changes), and the report reflects the law as of the transaction date.`;

    if (method === 'email') {
      try {
        const isAvailable = await MailComposer.isAvailableAsync();
        if (isAvailable) {
          await MailComposer.composeAsync({
            recipients: userEmail ? [userEmail] : [],
            subject,
            body,
          });
        } else {
          const mailUrl = `mailto:${encodeURIComponent(userEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
          Linking.openURL(mailUrl).catch(() => setError('Email is not available on this device. Please use the app on your phone.'));
        }
      } catch {
        setError('Unable to open email app');
      }
    } else {
      const whatsappMsg = body;
      const phone = clientMobile.replace(/[^0-9]/g, '');
      const phoneParam = phone.startsWith('91') ? phone : `91${phone}`;
      if (phone) {
        const webUrl = `https://wa.me/${phoneParam}?text=${encodeURIComponent(whatsappMsg)}`;
        Linking.openURL(webUrl).catch(() => setError('Unable to open WhatsApp'));
      } else {
        const webUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMsg)}`;
        Linking.openURL(webUrl).catch(() => setError('Unable to open WhatsApp'));
      }
    }
  }, [pdfUrl, selectedFY, investorName, userEmail, clientMobile]);

  const handlePreview = useCallback(() => {
    if (!pdfUrl) return;

    if (Platform.OS === 'web') {
      window.open(pdfUrl, '_blank');
    } else {
      setShowPreview(true);
    }
  }, [pdfUrl]);

  if (showPreview && pdfUrl) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background, paddingTop: headerHeight }]}>
        <View style={styles.previewHeader}>
          <Pressable
            onPress={() => setShowPreview(false)}
            style={[styles.backButton, { backgroundColor: theme.card }]}
            testID="button-back-preview"
          >
            <Feather name="arrow-left" size={20} color={theme.text} />
            <Text style={[styles.backText, { color: theme.text }]}>Back</Text>
          </Pressable>
          <Text style={[styles.previewTitle, { color: theme.text }]}>
            Tax Report - FY {selectedFY}
          </Text>
        </View>
        <WebView
          source={{ uri: pdfUrl }}
          style={styles.webview}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={GOLDEN_COLOR} />
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.md,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
    >
      {isAllMembers ? (
        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Feather name="info" size={20} color={GOLDEN_COLOR} />
          <Text style={[styles.infoText, { color: theme.secondaryText }]}>
            Capital Gain Tax Report is available only for individual members. Please select a specific member.
          </Text>
        </View>
      ) : !effectiveInvid ? (
        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Feather name="info" size={20} color={GOLDEN_COLOR} />
          <Text style={[styles.infoText, { color: theme.secondaryText }]}>
            Please login to view this report.
          </Text>
        </View>
      ) : (
        <>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              Capital Gain Tax Report
            </Text>
            <Text style={[styles.cardSubtitle, { color: theme.secondaryText }]}>
              Generate your detailed tax report with FIFO cost matching, grandfathering for equity, and tax classification.
            </Text>

            <Text style={[styles.label, { color: theme.secondaryText }]}>Financial Year</Text>
            <Pressable
              onPress={() => setShowFYPicker(!showFYPicker)}
              style={[styles.fySelector, { borderColor: theme.border, backgroundColor: theme.background }]}
              testID="button-fy-selector"
            >
              <Text style={[styles.fyText, { color: theme.text }]}>FY {selectedFY}</Text>
              <Feather name={showFYPicker ? "chevron-up" : "chevron-down"} size={18} color={theme.secondaryText} />
            </Pressable>

            {showFYPicker ? (
              <View style={[styles.fyDropdown, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <ScrollView style={styles.fyDropdownScroll} nestedScrollEnabled>
                  {fyOptions.map((fy) => (
                    <Pressable
                      key={fy}
                      onPress={() => {
                        setSelectedFY(fy);
                        setShowFYPicker(false);
                        setPdfUrl(null);
                        setError(null);
                      }}
                      style={[
                        styles.fyOption,
                        selectedFY === fy && { backgroundColor: `${GOLDEN_COLOR}15` },
                      ]}
                      testID={`button-fy-${fy}`}
                    >
                      <Text style={[
                        styles.fyOptionText,
                        { color: selectedFY === fy ? GOLDEN_COLOR : theme.text },
                        selectedFY === fy && { fontWeight: '700' },
                      ]}>
                        FY {fy}
                      </Text>
                      {selectedFY === fy ? (
                        <Feather name="check" size={16} color={GOLDEN_COLOR} />
                      ) : null}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <Pressable
              onPress={generatePdf}
              disabled={isGenerating}
              style={[styles.generateButton, isGenerating && { opacity: 0.7 }]}
              testID="button-generate-pdf"
            >
              {isGenerating ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Feather name="file-text" size={18} color="#fff" />
              )}
              <Text style={styles.generateButtonText}>
                {isGenerating ? 'Generating Report...' : 'Generate Tax Report'}
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View style={[styles.errorCard, { borderColor: '#E63946' }]}>
              <Feather name="alert-circle" size={18} color="#E63946" />
              <Text style={[styles.errorText, { color: '#E63946' }]}>{error}</Text>
            </View>
          ) : null}

          {pdfUrl ? (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.successHeader}>
                <View style={[styles.successIcon, { backgroundColor: '#22C55E15' }]}>
                  <Feather name="check-circle" size={24} color="#22C55E" />
                </View>
                <View style={styles.successTextContainer}>
                  <Text style={[styles.successTitle, { color: theme.text }]}>
                    Report Generated
                  </Text>
                  <Text style={[styles.successSubtitle, { color: theme.secondaryText }]}>
                    FY {selectedFY} Tax Report is ready
                  </Text>
                </View>
              </View>

              <View style={styles.actionsGrid}>
                <Pressable
                  onPress={handlePreview}
                  style={[styles.actionCard, { backgroundColor: '#0A4D6808', borderColor: '#0A4D6830' }]}
                  testID="button-preview-pdf"
                >
                  <View style={[styles.actionIconContainer, { backgroundColor: '#0A4D6815' }]}>
                    <Feather name="eye" size={22} color="#0A4D68" />
                  </View>
                  <Text style={[styles.actionLabel, { color: '#0A4D68' }]}>Preview</Text>
                </Pressable>

                <Pressable
                  onPress={handleDownload}
                  disabled={isDownloading}
                  style={[styles.actionCard, { backgroundColor: '#22C55E08', borderColor: '#22C55E30' }]}
                  testID="button-download-pdf"
                >
                  <View style={[styles.actionIconContainer, { backgroundColor: '#22C55E15' }]}>
                    {isDownloading ? (
                      <ActivityIndicator size="small" color="#22C55E" />
                    ) : (
                      <Feather name="download" size={22} color="#22C55E" />
                    )}
                  </View>
                  <Text style={[styles.actionLabel, { color: '#22C55E' }]}>
                    {isDownloading ? 'Saving...' : 'Download'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleShare('email')}
                  style={[styles.actionCard, { backgroundColor: `${GOLDEN_COLOR}08`, borderColor: `${GOLDEN_COLOR}30` }]}
                  testID="button-email-pdf"
                >
                  <View style={[styles.actionIconContainer, { backgroundColor: `${GOLDEN_COLOR}15` }]}>
                    <Feather name="mail" size={22} color={GOLDEN_COLOR} />
                  </View>
                  <Text style={[styles.actionLabel, { color: GOLDEN_COLOR }]}>Email</Text>
                </Pressable>

                <Pressable
                  onPress={() => handleShare('whatsapp')}
                  style={[styles.actionCard, { backgroundColor: '#25D36608', borderColor: '#25D36630' }]}
                  testID="button-whatsapp-pdf"
                >
                  <View style={[styles.actionIconContainer, { backgroundColor: '#25D36615' }]}>
                    <Feather name="message-circle" size={22} color="#25D366" />
                  </View>
                  <Text style={[styles.actionLabel, { color: '#25D366' }]}>WhatsApp</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={[styles.noteCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Feather name="info" size={16} color={theme.secondaryText} />
            <Text style={[styles.noteText, { color: theme.secondaryText }]}>
              This report includes detailed FIFO cost matching, grandfathering for equity purchases before 31-Jan-2018, and tax classification (STCG/LTCG) as per current tax rules.
            </Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: Spacing.lg,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  fySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    marginBottom: Spacing.md,
  },
  fyText: {
    fontSize: 15,
    fontWeight: '600',
  },
  fyDropdown: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
    maxHeight: 200,
    overflow: 'hidden',
  },
  fyDropdownScroll: {
    maxHeight: 200,
  },
  fyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  fyOptionText: {
    fontSize: 14,
  },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A4D68',
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    gap: 8,
    marginTop: Spacing.sm,
  },
  generateButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    backgroundColor: '#E6394610',
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: 13,
    flex: 1,
  },
  successHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: Spacing.lg,
  },
  successIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTextContainer: {
    flex: 1,
  },
  successTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  successSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionCard: {
    flex: 1,
    minWidth: '45%',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: 8,
  },
  actionIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
  },
  infoText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
  },
  noteText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: 12,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    gap: 6,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
});
