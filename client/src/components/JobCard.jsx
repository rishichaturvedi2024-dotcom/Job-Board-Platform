import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const JobCard = ({ job, onSave }) => {
    const [saved, setSaved] = useState(false);

    const handleSave = () => {
        onSave(job.id);
        setSaved(true);
    };

    return (
        <article className="job-card">
            <div className="job-card-top">
                <p className="job-company">{job.company}</p>
                <span className="job-type-chip">{job.jobType}</span>
            </div>

            <h3>{job.title}</h3>
            <p className="job-location">{job.location}</p>
            <p className="job-description">{job.description}</p>

            <div className="job-actions">
                <Link className="btn btn-ghost" to={`/job/${job.id}`}>View Details</Link>
                {onSave && (
                    <button onClick={handleSave} disabled={saved} className="btn btn-primary">
                        {saved ? 'Saved' : 'Save Job'}
                    </button>
                )}
            </div>
        </article>
    );
};

export default JobCard;
