import { Button, Container, Nav, Navbar } from "react-bootstrap"
import { Link, useLocation, useNavigate } from "react-router-dom"
import style from "../styles/NavBar.module.css"
import NavbarSearch from "./NavbarSearch"


interface NavbarLoggedOutViewProps{

}

const NavbarLoggedOutView = () => {

    const location= useLocation()
    const navigate= useNavigate()


    const goLoginPage = () => {
        navigate("/login", { state: { from: location.pathname } })
    }
    

    return(
        <Navbar className={` ${style.Navbar } `}  expand="xl" sticky="top">
            <Container className={style.navContainer}>
                <div className={style.navLeft}>
                    <Navbar.Brand className={style.textWhite} as={Link} to="/">
                        Rank2Go
                    </Navbar.Brand>
                    <Nav.Link className={style.textWhite} as={Link} to="/category">
                        category
                    </Nav.Link>
                </div>
                
                <NavbarSearch />
                <Navbar.Toggle aria-controls="main-navbar"/>
                <Navbar.Collapse id="main-navbar" className={style.navActions}>
                    
                    
                    
                    <Nav className={`${style.loggedNav} `}>
                        
                        <Nav.Item as={Button} className={`rounded-pill ${style.loginButton} `} onClick={goLoginPage}  >
                            login
                        </Nav.Item>

                        
                        
                        
                    </Nav>
                </Navbar.Collapse>    
            </Container>
        </Navbar>
    )
}

export default NavbarLoggedOutView
