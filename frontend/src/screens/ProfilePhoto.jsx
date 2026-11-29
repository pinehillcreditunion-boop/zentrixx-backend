import React, { useEffect, useState } from "react";
import styles from "./Login.module.css";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import ReactS3 from "react-s3";
import SubmitBtn from "../components/Submit";
import Loader from "../components/loader";
import { MODIFY_USER, profilePhoto } from "../store/action/userAppStorage";
import Modal from "../components/Modal/Modal";

window.Buffer = window.Buffer || require("buffer").Buffer;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function ProfilePhotoPage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.userAuth.user);
  const navigate = useNavigate();
  const [photo, setPhoto] = useState(null);
  const [photoDataURL, setPhotoDataURL] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [isErrorInfo, setIsErrorInfo] = useState("");
  const [redirectUrl, setRedirectUrl] = useState("");

  useEffect(() => {
    if (!photo) {
      setPhotoDataURL("");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(photo);
    setPhotoDataURL(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photo]);

  const changePhotoHandler = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
      setIsErrorInfo("Choose a JPG, PNG or WEBP image up to 5 MB.");
      setIsError(true);
      event.target.value = "";
      return;
    }
    setPhoto(file);
  };

  const submitHandler = async (event) => {
    event.preventDefault();
    if (!photo) {
      setIsErrorInfo("Choose a profile photo before uploading.");
      setIsError(true);
      return;
    }

    setIsLoading(true);
    try {
      const config = {
        dirName: process.env.REACT_APP_AWS_DIR_NAME,
        bucketName: process.env.REACT_APP_AWS_BUCKET_NAME,
        region: process.env.REACT_APP_AWS_REGION,
        accessKeyId: process.env.REACT_APP_AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.REACT_APP_AWS_SECRET_ACCESS_KEY,
      };

      if (!config.bucketName || !config.region || !config.accessKeyId || !config.secretAccessKey) {
        throw new Error("S3 upload is not configured. Check the frontend AWS environment variables.");
      }

      const uploadResult = await ReactS3.uploadFile(photo, config);
      if (uploadResult?.result?.status !== 204 || !uploadResult?.location) {
        throw new Error("The image could not be uploaded to Amazon S3.");
      }

      const result = await dispatch(profilePhoto({ profilePhotoUrl: uploadResult.location }));
      if (!result?.bool) {
        throw new Error(result?.message || "Could not save your profile photo.");
      }

      const updatedUser = {
        ...user,
        profilePhotoUrl: uploadResult.location,
        photoVerified: true,
      };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      dispatch({ type: MODIFY_USER, payload: { user: updatedUser } });

      setRedirectUrl("/dashboard");
      setIsErrorInfo("Your profile photo was uploaded and saved.");
      setIsError(true);
    } catch (error) {
      setRedirectUrl("");
      setIsErrorInfo(error.message || "Upload or save failed. Please try again.");
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const closeModal = () => {
    setIsError(false);
    if (redirectUrl) navigate(redirectUrl);
  };

  return (
    <>
      {isError && <Modal content={isErrorInfo} closeModal={closeModal} />}
      <div className={styles.screenContainer}>
        {isLoading && <Loader />}
        <div className={styles.rightContainer}>
          <form className={styles.rightformcontainer} onSubmit={submitHandler}>
            <div className={styles.navigate}>
              <span className="material-icons">arrow_back</span>
              <h2>Profile photo</h2>
            </div>
            <div className={styles.inputcontainer}>
              <p>Pick a profile image of yourself</p>
            </div>
            <div className={styles.inputcontainer}>
              <div className={styles.imageContainer}>
                {photoDataURL ? <img src={photoDataURL} alt="Selected profile preview" /> : <span className="material-icons">person</span>}
              </div>
            </div>
            <div className={styles.formCard}>
              <div className={styles.submit}>
                <input
                  placeholder="pick photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={changePhotoHandler}
                  disabled={isLoading}
                />
              </div>
              {photoDataURL && (
                <div className={styles.submit}>
                  <SubmitBtn style={{ borderRadius: "20px", marginBottom: "20px" }} text="Upload" />
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

export default ProfilePhotoPage;
