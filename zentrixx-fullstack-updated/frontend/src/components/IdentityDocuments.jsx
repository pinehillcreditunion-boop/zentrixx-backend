import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { MODIFY_USER, profilePhoto, registeration } from "../store/action/userAppStorage";
import ReactS3 from "react-s3";
import styles from "./IdentityDocuments.module.css";

window.Buffer = window.Buffer || require("buffer").Buffer;

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function IdentityDocuments() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.userAuth.user);

  const [identityFile, setIdentityFile] = useState(null);
  const [profileFile, setProfileFile] = useState(null);
  const [identityLoading, setIdentityLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [activeUpload, setActiveUpload] = useState("");
  const [identityError, setIdentityError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [identitySuccess, setIdentitySuccess] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const identityDone = Boolean(user?.passportUrl);
  const profileDone = Boolean(user?.profilePhotoUrl);
  const complete = identityDone && profileDone;

  const identityPreview = useMemo(
    () => identityFile ? URL.createObjectURL(identityFile) : "",
    [identityFile]
  );
  const profilePreview = useMemo(
    () => profileFile ? URL.createObjectURL(profileFile) : "",
    [profileFile]
  );

  useEffect(() => () => {
    if (identityPreview) URL.revokeObjectURL(identityPreview);
  }, [identityPreview]);

  useEffect(() => () => {
    if (profilePreview) URL.revokeObjectURL(profilePreview);
  }, [profilePreview]);

  const validateFile = (file) => {
    if (!file) return "Choose an image to continue.";
    if (!ACCEPTED_TYPES.includes(file.type)) return "Use a JPG, PNG or WEBP image.";
    if (file.size > MAX_FILE_SIZE) return "Each image must be 5 MB or smaller.";
    return "";
  };

  const handleFile = (event, type) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validationError = validateFile(file);
    if (validationError) {
      if (type === "identity") setIdentityError(validationError);
      else setProfileError(validationError);
      event.target.value = "";
      return;
    }

    if (type === "identity") {
      setIdentityError("");
      setIdentitySuccess("");
      setIdentityFile(file);
    } else {
      setProfileError("");
      setProfileSuccess("");
      setProfileFile(file);
    }
  };

  // Upload exactly one selected image directly to S3.
  const uploadToStorage = async (file) => {
    const config = {
      dirName: process.env.REACT_APP_AWS_DIR_NAME,
      bucketName: process.env.REACT_APP_AWS_BUCKET_NAME,
      region: process.env.REACT_APP_AWS_REGION,
      accessKeyId: process.env.REACT_APP_AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.REACT_APP_AWS_SECRET_ACCESS_KEY,
    };

    const requiredConfig = ["bucketName", "region", "accessKeyId", "secretAccessKey"];
    const missingConfig = requiredConfig.filter((key) => !config[key]);
    if (missingConfig.length) {
      throw new Error("S3 upload is not configured. Check the frontend AWS environment variables.");
    }

    const response = await ReactS3.uploadFile(file, config);
    if (response?.result?.status !== 204 || !response?.location) {
      throw new Error("The image could not be uploaded to Amazon S3.");
    }
    return response.location;
  };

  const updateStoredUser = (updatedUser) => {
    localStorage.setItem("user", JSON.stringify(updatedUser));
    dispatch({ type: MODIFY_USER, payload: { user: updatedUser } });
  };

  const submitIdentity = async (event) => {
    event.preventDefault();
    setIdentityError("");
    setIdentitySuccess("");

    const validationError = validateFile(identityFile);
    if (validationError) {
      setIdentityError(validationError);
      return;
    }

    setIdentityLoading(true);
    setActiveUpload("identity");
    try {
      const passportUrl = await uploadToStorage(identityFile);
      const result = await dispatch(registeration({
        Nid: user?.nid,
        country: user?.country,
        state: user?.state,
        address: user?.address,
        passportUrl,
      }));

      if (!result?.bool) {
        throw new Error(result?.message || "Your identity document URL could not be saved.");
      }

      updateStoredUser({
        ...user,
        passportUrl,
        infoVerified: true,
      });
      setIdentityFile(null);
      setIdentitySuccess("Your identity document has been uploaded and saved.");
    } catch (error) {
      setIdentityError(error.message || "Identity document upload failed. Please try again.");
    } finally {
      setIdentityLoading(false);
      setActiveUpload("");
    }
  };

  const submitProfile = async (event) => {
    event.preventDefault();
    setProfileError("");
    setProfileSuccess("");

    const validationError = validateFile(profileFile);
    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setProfileLoading(true);
    setActiveUpload("profile");
    try {
      const profilePhotoUrl = await uploadToStorage(profileFile);
      const result = await dispatch(profilePhoto({ profilePhotoUrl }));

      if (!result?.bool) {
        throw new Error(result?.message || "Your profile photo URL could not be saved.");
      }

      updateStoredUser({
        ...user,
        profilePhotoUrl,
        photoVerified: true,
      });
      setProfileFile(null);
      setProfileSuccess("Your profile photo has been uploaded and saved.");
    } catch (error) {
      setProfileError(error.message || "Profile photo upload failed. Please try again.");
    } finally {
      setProfileLoading(false);
      setActiveUpload("");
    }
  };

  if (!user || complete) return null;

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>ACCOUNT SETUP</span>
          <h3>Complete your identity profile</h3>
          <p>Upload each photo separately. Each submission is sent to Amazon S3 and saved to your account independently.</p>
        </div>
        <div className={styles.status}>
          <span /> Documents pending
        </div>
      </div>

      <div className={styles.uploadGrid}>
        <form className={styles.uploadTile} onSubmit={submitIdentity}>
          <div className={styles.tileTop}>
            <span className={styles.tileIcon}>▤</span>
            <span className={identityDone ? styles.done : styles.pending}>
              {identityDone ? "Uploaded" : "Required"}
            </span>
          </div>
          <h4>Government-issued ID</h4>
          <p>Upload a clear photo of your passport, national ID or driver's licence.</p>
          <div className={styles.preview}>
            {identityPreview ? (
              <img src={identityPreview} alt="Selected identity document preview" />
            ) : identityDone ? (
              <img src={user.passportUrl} alt="Uploaded identity document" />
            ) : (
              <span className={styles.placeholder}>ID PHOTO</span>
            )}
          </div>
          {!identityDone && (
            <>
              <label className={styles.fileButton}>
                Choose ID photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => handleFile(event, "identity")}
                  disabled={Boolean(activeUpload)}
                />
              </label>
              <div className={styles.footer}>
                <p>JPG, PNG or WEBP · Maximum 5 MB</p>
                <button type="submit" disabled={Boolean(activeUpload) || !identityFile}>
                  {identityLoading ? "Uploading ID..." : "Upload ID photo"}
                </button>
              </div>
            </>
          )}
          {identityError && <div className={styles.error} role="alert">{identityError}</div>}
          {identitySuccess && <div className={styles.success} role="status">{identitySuccess}</div>}
        </form>

        <form className={styles.uploadTile} onSubmit={submitProfile}>
          <div className={styles.tileTop}>
            <span className={styles.tileIcon}>◉</span>
            <span className={profileDone ? styles.done : styles.pending}>
              {profileDone ? "Uploaded" : "Required"}
            </span>
          </div>
          <h4>Profile photo</h4>
          <p>Choose a recent, clear photo of yourself. Your face should be easy to see.</p>
          <div className={`${styles.preview} ${styles.profilePreview}`}>
            {profilePreview ? (
              <img src={profilePreview} alt="Selected profile photo preview" />
            ) : profileDone ? (
              <img src={user.profilePhotoUrl} alt="Uploaded profile photo" />
            ) : (
              <span className={styles.placeholder}>YOUR PHOTO</span>
            )}
          </div>
          {!profileDone && (
            <>
              <label className={styles.fileButton}>
                Choose profile photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => handleFile(event, "profile")}
                  disabled={Boolean(activeUpload)}
                />
              </label>
              <div className={styles.footer}>
                <p>JPG, PNG or WEBP · Maximum 5 MB</p>
                <button type="submit" disabled={Boolean(activeUpload) || !profileFile}>
                  {profileLoading ? "Uploading photo..." : "Upload profile photo"}
                </button>
              </div>
            </>
          )}
          {profileError && <div className={styles.error} role="alert">{profileError}</div>}
          {profileSuccess && <div className={styles.success} role="status">{profileSuccess}</div>}
        </form>
      </div>
    </section>
  );
}

export default IdentityDocuments;
