import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FiCheck } from "react-icons/fi";
import { AppDispatch, RootState } from "../../store/store";
import { clearUser, fetchUser } from "../../store/features/user/userSlice";
import * as api from "../../network/account_api";
import ChangeEmailDialog from "../ChangeEmailDialog";
import ChangePasswordDialog from "../ChangePasswordDialog";
import style from "../../styles/Account.module.css";

const AccountUserSettingsPage = () => {
    const user = useSelector((state: RootState) => state.user.user);
    const dispatch = useDispatch<AppDispatch>();
    const navigate = useNavigate();
    const [dialog, setDialog] = useState<"email" | "password" | null>(null);
    const [busy, setBusy] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const refresh = useCallback(() => {
        void dispatch(fetchUser()).unwrap().catch(() => setError("Could not refresh your account. Please try again."));
    }, [dispatch]);
    useEffect(() => {
        refresh();
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, [refresh]);
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [cooldown]);
    async function verify() {
        setBusy(true); setError(""); setMessage("");
        try { const result = await api.requestVerification(); setMessage(result.message); setCooldown(60); }
        catch (failure) {
            setError(api.accountErrorMessage(failure));
            if (failure instanceof api.AccountApiError && failure.retryAfter) setCooldown(failure.retryAfter);
        } finally { setBusy(false); }
    }
    function completed(result: api.AccountResult) {
        setDialog(null);
        if (result.requiresLogin) {
            dispatch(clearUser()); navigate("/login", { replace: true, state: { message: result.message } });
        } else { setError(""); setMessage(result.message); }
    }
    if (!user) return null;
    return (
        <>
            {message && <Alert variant="success" role="status">{message}</Alert>}
            {error && <Alert variant="danger" role="alert">{error} <button className={style.button} onClick={refresh}>Refresh</button></Alert>}
            <section className={style.card} aria-labelledby="account-user-info-title">
                <h1 className={style.title} id="account-user-info-title">User info</h1>
                <div className={style.emailRow}>
                    <div><p className={style.label}>Email</p><p className={style.email}>{user.email}</p></div>
                    {user.emailVerified
                        ? <span className={style.verified}>Email verified <FiCheck aria-hidden="true" /></span>
                        : <button type="button" className={style.button} disabled={busy || cooldown > 0} onClick={verify}>{busy ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Verify email"}</button>}
                </div>
                <div className={style.actions}>
                    <button type="button" className={style.button} onClick={() => setDialog("email")}>Change email</button>
                    <button type="button" className={style.button} onClick={() => setDialog("password")}>Change password</button>
                </div>
            </section>
            {dialog === "email" && <ChangeEmailDialog onClose={() => setDialog(null)} onComplete={completed} />}
            {dialog === "password" && <ChangePasswordDialog onClose={() => setDialog(null)} onComplete={completed} />}
        </>
    );
};
export default AccountUserSettingsPage;
