import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NarrowPanel from '../../components/NarrowPanel/NarrowPanel';
import './ProfilePage.css';

function Field({ label, value }) {
  return (
    <div className="profile-field">
      <span className="profile-field-label">{label}</span>
      <span className={`profile-field-value ${!value ? 'profile-field-value--empty' : ''}`}>
        {value || '—'}
      </span>
    </div>
  );
}

function formatDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function ProfilePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    fetch('http://localhost:8000/me', {
      headers: { 'Authorization': `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Не удалось загрузить профиль');
        return res.json();
      })
      .then(setUser)
      .catch((err) => {
        setError(err.message);
        console.error('Profile load error:', err);
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    navigate('/login', { replace: true });
  };

  const handleEdit = () => {
    console.log('Редактирование данных');
  };

  if (loading) {
    return (
      <div className="profile-page">
        <header className="profile-header" />
        <NarrowPanel active="settings" />
        <main className="profile-main">
          <div className="profile-loading">Загрузка профиля...</div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="profile-page">
        <header className="profile-header" />
        <NarrowPanel active="settings" />
        <main className="profile-main">
          <div className="profile-error">Ошибка: {error}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="profile-page">
      <header className="profile-header" />
      <NarrowPanel active="settings" />

      <main className="profile-main">
        <div className="profile-avatar-column">
          <div className="profile-avatar">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" />
            ) : (
              'Ава'
            )}
          </div>
          <button type="button" className="profile-button profile-button--dark">
            Изменить фото
          </button>
        </div>

        <div className="profile-data-column">
          <div className="profile-card">
            <h2 className="profile-card-title">Данные</h2>

            <div className="profile-row">
              <Field label="имя" value={user?.first_name} />
              <Field label="фамилия" value={user?.last_name} />
            </div>

            <Field label="имя пользователя" value={user?.username} />
            <Field label="E-mail" value={user?.email} />
            <Field label="день рождения" value={formatDate(user?.birth_date)} />
            <Field label="о себе" value={user?.about} />
          </div>

          <div className="profile-actions">
            <button
              type="button"
              className="profile-button profile-button--dark"
              onClick={handleEdit}
            >
              Редактировать данные
            </button>
            <button
              type="button"
              className="profile-button profile-button--danger"
              onClick={handleLogout}
            >
              Выйти
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default ProfilePage;