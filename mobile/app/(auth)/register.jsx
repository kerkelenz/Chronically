import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import ScreenBackground from "../../components/ScreenBackground";
import FloatingPetals from "../../components/FloatingPetals";
import BrandWordmark from "../../components/BrandWordmark";
import AuthField from "../../components/AuthField";
import { useAuth } from "../../context/AuthContext";
import ResendVerification from "../../components/ResendVerification";
import { openLink } from "../../lib/openLink";
import { frontText } from "../../theme/surfaces";

export default function RegisterScreen() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const { signUp } = useAuth();
  const router = useRouter();

  async function handleRegister() {
    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      setError("All fields are required.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const address = email.trim().toLowerCase();
      const data = await signUp(username.trim(), address, password);
      setRegisteredEmail(address);
      setSuccessMessage(
        data?.message || "Account created — check your email to verify, then log in."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successMessage) {
    return (
      <ScreenBackground blobVariant="auth">
        <FloatingPetals />
        <View style={styles.centeredFull}>
          <View style={styles.header}>
            <BrandWordmark fontSize={30} />
            <Text style={styles.tagline}>
              your daily companion for the chronic life.
            </Text>
          </View>
          <View>
            <Text style={styles.successTitle}>Almost there!</Text>
            <Text style={styles.successBody}>{successMessage}</Text>
            <ResendVerification email={registeredEmail} />
            <TouchableOpacity
              style={styles.button}
              onPress={() => router.replace("/(auth)/login")}
              activeOpacity={0.85}
            >
              <Text style={styles.buttonText}>Go to log in</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground blobVariant="auth">
      <FloatingPetals />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <BrandWordmark fontSize={30} />
            <Text style={styles.tagline}>
              your daily companion for the chronic life.
            </Text>
          </View>

          <View>
            <Text style={styles.title}>Welcome to Chronically</Text>
            <AuthField
              value={username}
              onChangeText={setUsername}
              placeholder="Username"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              blurOnSubmit={false}
            />
            <AuthField
              style={styles.fieldSpaced}
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              blurOnSubmit={false}
            />
            <AuthField
              style={styles.fieldSpaced}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="next"
              blurOnSubmit={false}
            />
            <AuthField
              style={styles.fieldSpaced}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm password"
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={handleRegister}
            />

            {!!error && <Text style={styles.error}>{error}</Text>}

            <TouchableOpacity
              style={[styles.button, isSubmitting && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#7C6BAE" />
              ) : (
                <Text style={styles.buttonText}>Create Account</Text>
              )}
            </TouchableOpacity>
            <Text style={styles.agreementText}>
              By creating an account, you agree to our{" "}
              <Text
                style={styles.agreementLink}
                onPress={() => openLink("https://mychronically.app/terms")}
              >
                Terms of Service
              </Text>{" "}
              and{" "}
              <Text
                style={styles.agreementLink}
                onPress={() => openLink("https://mychronically.app/privacy")}
              >
                Privacy Policy
              </Text>
              .
            </Text>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => router.replace("/(auth)/login")}
              accessibilityRole="link"
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            >
              <Text style={styles.link}>Already have an account? Log in</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  centeredFull: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  header: {
    alignItems: "center",
    marginBottom: 24,
  },
  tagline: { ...frontText.tagline, marginTop: 6 },
  title: { ...frontText.title, marginBottom: 14 },
  fieldSpaced: { marginTop: 12 },
  error: { ...frontText.error, marginTop: 14 },
  button: {
    backgroundColor: "white",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: "Lato_700Bold",
    fontSize: 16,
    color: "#7C6BAE",
    letterSpacing: 0.5,
  },
  successTitle: { ...frontText.successTitle, marginBottom: 16 },
  successBody: { ...frontText.successBody, marginBottom: 8 },
  footer: {
    alignItems: "center",
    marginTop: 24,
  },
  link: frontText.link,
  agreementText: { ...frontText.legal, textAlign: "center", marginTop: 16, lineHeight: 17 },
  agreementLink: { fontFamily: "Lato_700Bold", textDecorationLine: "underline" },
});
