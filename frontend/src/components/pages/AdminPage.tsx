import { Alert, Container } from "react-bootstrap";
import { useSelector } from "react-redux";
import { Link, NavLink, Outlet } from "react-router-dom";
import { RootState } from "../../store/store";
import style from "../../styles/AdminPage.module.css";

const AdminPage = () => {
    const { user, loading } = useSelector((state: RootState) => state.user);

    if (loading) {
        return <Container className="py-4"><p role="status">Loading admin panel...</p></Container>;
    }

    if (user?.role !== "admin") {
        return (
            <Container className="py-4">
                <Alert variant="warning">
                    Administrator access is required.
                    {!user && <> <Link to="/login">Sign in</Link></>}
                </Alert>
            </Container>
        );
    }

    return (
        <div className={style.adminLayout}>
            <aside className={style.sidebar}>
                <p className={style.sidebarTitle}>Admin</p>
                <nav className={style.navigation} aria-label="Admin navigation">
                    <NavLink
                        to="/admin/server-buttons"
                        className={({ isActive }) => `${style.navLink} ${isActive ? style.navLinkActive : ""}`}
                    >
                        Server Buttons
                    </NavLink>
                    <NavLink
                        to="/admin/users-offers"
                        className={({ isActive }) => `${style.navLink} ${isActive ? style.navLinkActive : ""}`}
                    >
                        Users &amp; Offers
                    </NavLink>
                </nav>
            </aside>
            <main className={style.content}>
                <Outlet />
            </main>
        </div>
    );
};

export default AdminPage;
