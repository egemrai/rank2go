import { useForm } from "react-hook-form"
import { LoginCredentials, SignUpCredentials } from "../../network/offers_api"
import { Alert, Button, Container, Form, InputGroup, Nav } from "react-bootstrap";
import style from "../../styles/LoginPage.module.css"
import { useEffect, useState } from "react";
import * as offers_api from "../../network/offers_api"
import { FaEyeSlash, FaEye } from "react-icons/fa"
import { Link, useLocation, useNavigate } from "react-router-dom";

interface LoginPageProps {
    onLoginSuccess: () => Promise<unknown>,
    onSignupSuccessfull: () => Promise<unknown>
}

const LoginPage = ({ onLoginSuccess, onSignupSuccessfull }: LoginPageProps) => {

    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        document.body.style.backgroundColor = "#FAFAFA"
    }, [])

    const [error, setError] = useState("")
    const [showLoginForm, setShowLoginForm] = useState<boolean>(true)
    const [showSignUpForm, setshowSignUpForm] = useState<boolean>(false)
    const [showPassword, setShowPassword] = useState<boolean>(false)

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting }
    } = useForm<LoginCredentials>({ mode: "all" }) //mode validation trigger seçenekleri için, all hepsinde tetikliyor

    //const { onChange, onBlur, name, ref } = register('username'); üstteki mode:all dalgasını farklı yoldan yapmaya yarıyor ama çalışmadı

    const submitLogin = async (credentials: LoginCredentials) => {
        try {
            setError("")
            await offers_api.login(credentials)
            await onLoginSuccess()
            const from = location.state?.from
            navigate(typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "/", { replace: true })
        } catch (error) {
            setError(error instanceof Error ? error.message : "The request could not be completed.")
        }
    }


    const {
        register: register2,
        watch: watch2,
        handleSubmit: handleSubmit2,
        formState: { errors: errors2, isSubmitting: isSubmitting2 }
    } = useForm<SignUpCredentials>({ mode: "all" })

    const passwordSignUp = watch2("password")

    const submitSignUp = async (credentials: SignUpCredentials) => {
        try {
            setError("")
            await offers_api.signUp(credentials)
            await onSignupSuccessfull()
            navigate("/account/user-settings", { replace: true })
        } catch (error) {
            setError(error instanceof Error ? error.message : "The request could not be completed.")
        }
    }



    const regex832 = /^.{8,32}$/
    const regexBig = /[A-Z]/
    const regexSmall = /[a-z]/
    const regexNumber = /[0-9]/
    return (
        <>
            <Container>
                {typeof location.state?.message === "string" && <Alert variant="success" role="status">{location.state.message}</Alert>}
                {error && <Alert variant="danger" role="alert">{error}</Alert>}
                {showLoginForm &&
                    <Container className={`${style.loginContainer}`}>
                        <div className={`${style.loginDiv}`}>
                            <Form onSubmit={handleSubmit(submitLogin)}
                                id="loginForm"
                            >
                                <Form.Group className={`${style.loginText} mb-4`} controlId={"usernameLogin"}>
                                    <Form.Label id="usernameLogin">{"username"}</Form.Label>
                                    <Form.Control
                                        {...register("username", {
                                            required: "Required",
                                            maxLength: {
                                                value: 100,
                                                message: 'Username must be at most 100 characters.'
                                            }
                                        })}
                                        isInvalid={!!errors?.username}
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors?.username?.message}
                                    </Form.Control.Feedback>
                                </Form.Group>

                                <Form.Group className={`${style.loginText} mb-4`} controlId={"password"}>
                                    <Form.Label>{"password"}</Form.Label>
                                    <InputGroup>
                                        <Form.Control
                                            type={showPassword
                                                ? "text"
                                                : "password"
                                            }
                                            {...register("password", {
                                                required: "Required",   //regex kullansan bile her türlü required da kullanmak gerekiyor
                                                pattern: {
                                                    value: /^.{1,32}$/,
                                                    message: 'Password must be between 1 and 32 characters.'
                                                }
                                            })}
                                            isInvalid={!!errors?.password}
                                        />
                                        <Button onClick={() => setShowPassword(!showPassword)}>
                                            {showPassword
                                                ? <FaEye />
                                                : <FaEyeSlash />}
                                        </Button>
                                    </InputGroup>

                                    <Form.Control.Feedback type="invalid">
                                        {errors?.password?.message}
                                        {/* <Container className={`${style.container}`}>
                        {regex832.test(passwordLogin) 
                        ?<span className={`${style.green}`}>8-32 characters,</span>
                        :<span>8-32 characters,</span>
                        }
                    </Container> */}
                                    </Form.Control.Feedback>
                                </Form.Group>

                                <Button

                                    className={`${style.submitButton}`}
                                    type="submit"
                                    form="loginForm"
                                    disabled={isSubmitting}
                                >
                                    Log In
                                </Button>
                                <p className="text-center mt-3"><Link className={style.forgotPasswordLink} to="/forgot-password">Forgot password?</Link></p>
                                <p className={`${style.NewToRank2Go}`}>
                                    New to Rank2Go?
                                    <Nav.Link onClick={() => {
                                        setShowLoginForm(false)
                                        setshowSignUpForm(true)
                                    }
                                    }
                                        className={`${style.gotoSignUp}`} >
                                        Sign up!
                                    </Nav.Link>
                                </p>

                            </Form>
                        </div>
                    </Container>}
                {/* ------------------------------------------------SIGNUP------------------------------------------------------------- */}
                {showSignUpForm &&
                    <Container className={`${style.loginContainer}`}>
                        <div className={`${style.loginDiv}`}>
                            <Form onSubmit={handleSubmit2(submitSignUp)}
                                id="SignUpForm"
                            >
                                <Form.Group className={`${style.loginText} mb-4`} controlId={"username"}>
                                    <Form.Label>{"username"}</Form.Label>
                                    <Form.Control
                                        {...register2("username", {
                                            required: "Username must be at least 4 characters.",
                                            minLength: {
                                                value: 4,
                                                message: "Username must be at least 4 characters."
                                            },
                                            maxLength: {
                                                value: 22,
                                                message: "Username must be at most 22 characters."
                                            },
                                            pattern: {
                                                value: /^[a-z](?:[a-z0-9]|[_.](?![_.])){3,21}$/,
                                                message: "Invalid username format"
                                            },
                                            validate: value => !/\s/.test(value) || "Invalid username format"
                                        }
                                        )}
                                        isInvalid={!!errors2?.username}
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors2?.username?.message}

                                    </Form.Control.Feedback>
                                </Form.Group>

                                <Form.Group className={`${style.loginText} mb-4`} controlId={"email"}>
                                    <Form.Label>{"email"}</Form.Label>
                                    <Form.Control
                                        {...register2("email", {
                                            required: "Required",
                                            pattern: {
                                                value: /[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?/g,
                                                message: 'write proper email'
                                            }
                                        }
                                        )}
                                        isInvalid={!!errors2?.email}
                                    />
                                    <Form.Control.Feedback type="invalid">
                                        {errors2?.email?.message}

                                    </Form.Control.Feedback>
                                </Form.Group>

                                <Form.Group className={`${style.loginText} mb-4`} controlId={"password"}>
                                    <Form.Label>{"password"}</Form.Label>
                                    <InputGroup>
                                        <Form.Control
                                            type={showPassword
                                                ? "text"
                                                : "password"
                                            }
                                            {...register2("password", {
                                                required: "Required",
                                                pattern: {
                                                    value: /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[a-zA-Z]).{8,32}$/,
                                                    message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and be between 8-32 characters.'
                                                }
                                            })}
                                            isInvalid={!!errors2?.password}
                                        />
                                        <Button onClick={() => setShowPassword(!showPassword)}>
                                            {showPassword
                                                ? <FaEye />
                                                : <FaEyeSlash />}
                                        </Button>


                                        <Form.Control.Feedback type="invalid">
                                            {/* {errors2?.password?.message}  */}
                                            {
                                                <>
                                                    <Container className={`${style.container}`}>
                                                        {regex832.test(passwordSignUp)
                                                            ? <span className={`${style.green}`}>8-32 characters,</span>
                                                            : <span>8-32 characters,</span>
                                                        }
                                                        {regexBig.test(passwordSignUp)
                                                            ? <span className={`${style.green}`}> min 1 uppercase letter,</span>
                                                            : <span> min 1 uppercase letter,</span>
                                                        }
                                                        {regexSmall.test(passwordSignUp)
                                                            ? <span className={`${style.green}`}> min 1 lowercase letter,</span>
                                                            : <span> min 1 lowercase letter,</span>
                                                        }
                                                        {regexNumber.test(passwordSignUp)
                                                            ? <span className={`${style.green}`}> min 1 number</span>
                                                            : <span> min 1 number</span>
                                                        }
                                                    </Container>
                                                </>
                                            }
                                        </Form.Control.Feedback>
                                    </InputGroup>
                                </Form.Group>

                                <Button className={`${style.submitButton}`}
                                    type="submit"
                                    form="SignUpForm"
                                    disabled={isSubmitting2}
                                >
                                    Sign Up
                                </Button>
                                <p className={`${style.NewToRank2Go}`}>
                                    Already have an account?
                                    <Nav.Link onClick={() => {
                                        setShowLoginForm(true)
                                        setshowSignUpForm(false)
                                    }
                                    }
                                        className={`${style.gotoSignUp}`} >
                                        Login!
                                    </Nav.Link>
                                </p>

                            </Form>
                        </div>
                    </Container>}
            </Container>
        </>
    )
}

export default LoginPage





