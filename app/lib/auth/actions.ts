"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../supabase/server";
import { getSiteUrl } from "../supabase/config";
import {
  getPasswordUpdateUrl,
  getPasswordResetErrorMessage,
  sendPasswordResetEmail,
} from "../supabase/passwordReset";
import { getDefaultPathForRole, getIjsIpadAccount, getSignupDepartment, resolveLoginEmail, WINKEL_STORE_IDS } from "./access";
import { notifyNewSignup } from "./signupNotification";

export type AuthActionState = {
  ok?: boolean;
  message?: string;
};

function cleanEmail(value: FormDataEntryValue | null) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function cleanText(value: FormDataEntryValue | null) {
  return String(value || "").trim();
}

function getRedirectTarget(value: FormDataEntryValue | null) {
  const next = cleanText(value);
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";

  return next;
}

function getAuthErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback;

  const message = error.message || fallback;
  const normalizedMessage = message.toLowerCase();

  if (
    normalizedMessage.includes("already registered") ||
    normalizedMessage.includes("already exists") ||
    normalizedMessage.includes("user already")
  ) {
    return "Dit e-mailadres heeft al een account. Log in of gebruik wachtwoord vergeten.";
  }

  if (
    normalizedMessage.includes("weak_password") ||
    normalizedMessage.includes("weak password") ||
    normalizedMessage.includes("password should") ||
    normalizedMessage.includes("password must") ||
    normalizedMessage.includes("password")
  ) {
    return "Dit wachtwoord voldoet niet aan de regels. Gebruik minimaal 8 tekens, liefst met een hoofdletter, cijfer en teken.";
  }

  if (
    normalizedMessage.includes("signup") &&
    normalizedMessage.includes("disabled")
  ) {
    return "Aanmelden staat nog uit in Supabase. Zet Sign ups aan bij Authentication.";
  }

  return `Aanmelden lukt niet: ${message}`;
}

export async function loginAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const login = cleanText(formData.get("email"));
  const email = resolveLoginEmail(login);
  const password = cleanText(formData.get("password"));
  const remember = formData.get("remember") === "on";
  const next = getRedirectTarget(formData.get("next"));

  if (!login || !password) {
    return { message: "Vul je e-mailadres of inlognaam en je wachtwoord in." };
  }
  if (!email) return { message: "Deze login klopt niet." };

  try {
    const supabase = await createClient({ remember });
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { message: "Deze login klopt niet." };
    }

    const { data: claimsData } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;

    if (userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("active")
        .eq("id", userId)
        .maybeSingle();

      if (!profile || !profile.active) {
        await supabase.auth.signOut();
        return { message: "Dit account wacht nog op goedkeuring of is gedeactiveerd. Neem contact op met de beheerder." };
      }
    }
  } catch (error) {
    return {
      message:
        error instanceof Error
          ? error.message
          : "Inloggen lukt nu niet. Controleer de Supabase instellingen.",
    };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function requestPasswordResetAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = cleanEmail(formData.get("email"));

  if (getIjsIpadAccount(resolveLoginEmail(email))) {
    return { message: "Vraag de beheerder om hulp met het wachtwoord van de ijs-iPad." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { message: "Vul een geldig e-mailadres in." };
  }

  try {
    const { error } = await sendPasswordResetEmail(
      email,
      getPasswordUpdateUrl(getSiteUrl())
    );

    if (error) {
      console.error("Resetmail mislukt", { code: error.code, status: error.status });
      return { message: getPasswordResetErrorMessage(error) };
    }
  } catch (error) {
    return {
      message: getPasswordResetErrorMessage(error),
    };
  }

  return {
    ok: true,
    message:
      "Als dit e-mailadres bekend is, ontvang je een resetlink. Controleer ook je spammap en gebruik de meest recente mail.",
  };
}

export async function signupAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const fullName = cleanText(formData.get("full_name"));
  const email = cleanEmail(formData.get("email"));
  const password = cleanText(formData.get("password"));
  const department = getSignupDepartment(cleanText(formData.get("department")));
  const requestedStore = cleanText(formData.get("store"));

  if (!fullName || !email || !password || !department) {
    return { message: "Vul je naam, e-mail, wachtwoord en afdeling in." };
  }
  if (!email.includes("@") || email.endsWith("@ipad.strik.invalid")) {
    return { message: "Gebruik je eigen e-mailadres voor een nieuwe aanvraag." };
  }

  if (department.id === "winkel" && !WINKEL_STORE_IDS.includes(requestedStore as (typeof WINKEL_STORE_IDS)[number])) {
    return { message: "Kies de winkel waarvoor je toegang aanvraagt." };
  }

  const store = department.id === "winkel" ? requestedStore : department.store;

  if (password.length < 8) {
    return { message: "Gebruik minimaal 8 tekens voor je wachtwoord." };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${getSiteUrl()}/auth/callback?next=${getDefaultPathForRole(department.role)}`,
        data: {
          full_name: fullName,
          role: department.role,
          store,
          permissions: department.permissions || {},
          active: false,
        },
      },
    });

    if (error) {
      return {
        message: getAuthErrorMessage(
          error,
          "Aanmelden lukt niet. Probeer het nog een keer."
        ),
      };
    }

    if (data.user?.identities?.length) {
      await notifyNewSignup({
        id: data.user.id,
        fullName,
        email,
        department: department.label,
        store,
      });
    }

    if (!data.session) {
      return {
        ok: true,
        message:
          "Je aanvraag is ontvangen. Controleer eventueel je mailbox. Je kunt inloggen zodra een beheerder je account heeft goedgekeurd.",
      };
    }
  } catch (error) {
    return {
      message:
        error instanceof Error
          ? error.message
          : "Aanmelden lukt nu niet. Controleer de Supabase instellingen.",
    };
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  return {
    ok: true,
    message: "Je aanvraag is ontvangen. Een beheerder moet je account eerst goedkeuren.",
  };
}

export async function updatePasswordAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const password = cleanText(formData.get("password"));
  const confirmPassword = cleanText(formData.get("confirmPassword"));

  if (password.length < 8) {
    return { message: "Gebruik minimaal 8 tekens." };
  }

  if (password !== confirmPassword) {
    return { message: "De wachtwoorden zijn niet hetzelfde." };
  }

  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      return {
        message:
          "Deze resetlink is verlopen of niet goed geopend. Vraag een nieuwe resetmail aan.",
      };
    }

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      return {
        message:
          error.message ||
          "Het nieuwe wachtwoord kon niet worden opgeslagen.",
      };
    }
  } catch (error) {
    return {
      message:
        error instanceof Error
          ? error.message
          : "Het nieuwe wachtwoord kon niet worden opgeslagen.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
