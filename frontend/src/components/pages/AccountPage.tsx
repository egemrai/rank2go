import { useEffect } from "react";
import { Container } from "react-bootstrap";
import { useSelector } from "react-redux";
import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { RootState } from "../../store/store";
import style from "../../styles/Account.module.css";

const AccountPage = () => {
    const { user, loading } = useSelector((state: RootState) => state.user);
    const location = useLocation();
    useEffect(() => {
        const background = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";
        return () => { document.body.style.backgroundColor = background; };
    }, []);
    if (loading && !user) return <Container className="py-4"><p role="status">Loading your account…</p></Container>;
    if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return (
        <main className={style.page}>
            <Container className={style.layout}>
                <aside className={style.sidebar}>
                    <p className={style.sidebarTitle}>Account settings</p>
                    <hr className={style.divider} />
                    <nav className={style.navigation} aria-label="Account settings">
                        <NavLink to="/account/profile" className={({ isActive }) => `${style.navLink} ${isActive ? style.active : ""}`}>Profile</NavLink>
                        <NavLink to="/account/user-settings" className={({ isActive }) => `${style.navLink} ${isActive ? style.active : ""}`}>User settings</NavLink>
                    </nav>
                </aside>
                <div className={style.content}><Outlet /></div>
            </Container>
        </main>
    );
};

export const AccountProfilePage = () => (
    <section className={style.card} aria-labelledby="account-profile-title">
        <h1 className={style.title} id="account-profile-title">Profile</h1>
        <p className={style.muted}>Eklenecek.</p>
    </section>
);

export default AccountPage;
