"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can, isUserRole } from "@/shared/auth/roles";
import { bridgeActor } from "@/backend/bridge/permissions";
import { BridgeError, type BridgeActor } from "@/shared/bridge/shared";
import { audit, withinLimit } from "@/backend/bridge/db";
import { account, accountId, changeAccount, writeAssignment } from "../access/accounts";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export interface UserActionState {
  error: string | null;
  message: string | null;
}

async function manageAccount(formData: FormData, update: (actor: BridgeActor, id: string, t: Translate) => Promise<string>): Promise<UserActionState> {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  const actor = bridgeActor(user);
  if (!user || !actor || actor.role !== "admin" || !can(user.role, "users.manage")) {
    return { error: t("Only administrators can manage users.", "వినియోగదారులను నిర్వాహకులు మాత్రమే నిర్వహించగలరు.", "केवल प्रशासक उपयोगकर्ता प्रबंधित कर सकते हैं।"), message: null };
  }
  if (!withinLimit(actor.id + "/users.manage")) {
    return { error: t("Please try again in a minute.", "ఒక నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి.", "एक मिनट बाद फिर प्रयास करें।"), message: null };
  }
  try {
    const id = accountId(formData.get("userId"));
    const message = await changeAccount(id, () => update(actor, id, t));
    revalidatePath("/dashboard/users");
    revalidatePath("/dashboard/access");
    return { error: null, message };
  } catch (error) {
    return { error: error instanceof BridgeError ? error.message : t("Could not update the account.", "ఖాతా నవీకరించలేకపోయాం.", "खाता अपडेट नहीं हो सका।"), message: null };
  }
}

/**
 * Change another account's role.
 *
 * This uses the service client, which bypasses RLS — so the `users.manage`
 * check below is the ONLY thing standing between a caller and full control of
 * every account. It must come first and must not be removable.
 */
export async function updateUserRole(
  _prev: UserActionState,
  formData: FormData
): Promise<UserActionState> {
  return manageAccount(formData, async (actor, id, t) => {
    const role = formData.get("role");
    if (!isUserRole(role)) throw new BridgeError(400, t("Unknown role.", "తెలియని పాత్ర.", "अज्ञात भूमिका।"));
    if (id === actor.id && role !== "admin") {
      throw new BridgeError(403, t("You cannot remove your own administrator role.", "మీ స్వంత నిర్వాహక పాత్రను తొలగించలేరు.", "आप अपनी प्रशासक भूमिका नहीं हटा सकते।"));
    }
    const current = await account(id);
    if (current.role === role) return t("Role unchanged.", "పాత్రలో మార్పు లేదు.", "भूमिका नहीं बदली।");

    // Clear grants first so switching back to faculty can never restore old HOD privileges.
    await writeAssignment(id, null, null);
    audit(actor, "access.reset", id, "Role change");
    const { error } = await getServiceClient().rpc("set_user_role", { p_user_id: id, p_role: role });
    if (error) {
      throw new BridgeError(502, t("Campus access was cleared but the role could not be updated.", "క్యాంపస్ అనుమతి తొలగించబడింది కానీ పాత్ర నవీకరించలేకపోయాం.", "कैंपस पहुँच हटाई गई पर भूमिका अपडेट नहीं हुई।"));
    }
    audit(actor, "account.role", id, current.role + " → " + role);
    return t("Role updated. Set department access in Campus access.", "పాత్ర నవీకరించబడింది. విభాగ అనుమతిని క్యాంపస్ యాక్సెస్‌లో సెట్ చేయండి.", "भूमिका अपडेट हुई। विभाग पहुँच कैंपस एक्सेस में तय करें।");
  });
}

/** Deactivate or reactivate an account without deleting its history. */
export async function setUserActive(
  _prev: UserActionState,
  formData: FormData
): Promise<UserActionState> {
  return manageAccount(formData, async (actor, id, t) => {
    const value = formData.get("isActive");
    if (value !== "true" && value !== "false") throw new BridgeError(400, t("Invalid status.", "చెల్లని స్థితి.", "अमान्य स्थिति।"));
    const active = value === "true";
    if (id === actor.id && !active) throw new BridgeError(403, t("You cannot deactivate your own account.", "మీ స్వంత ఖాతాను నిలిపివేయలేరు.", "आप अपना खाता निष्क्रिय नहीं कर सकते।"));
    const { error, data } = await getServiceClient().from("profiles")
      .update({ is_active: active }).eq("id", id).select("id").maybeSingle();
    if (error || !data) throw new BridgeError(502, t("Could not update the account.", "ఖాతా నవీకరించలేకపోయాం.", "खाता अपडेट नहीं हो सका।"));
    audit(actor, active ? "account.reactivated" : "account.deactivated", id);
    return active ? t("Account reactivated.", "ఖాతా మళ్ళీ సక్రియం చేయబడింది.", "खाता फिर सक्रिय हुआ।") : t("Account deactivated.", "ఖాతా నిలిపివేయబడింది.", "खाता निष्क्रिय हुआ।");
  });
}
